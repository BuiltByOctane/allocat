"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/Icon";
import { ChatGreeting, ChatHeader, NewChatButton, PromptCards, useFirstName } from "../ChatChrome";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { toISODate } from "@/lib/budget/period";
import { noEmDash } from "@/lib/text/noEmDash";
import { applyChatActions, buildChatContext, type BillChatReply } from "@/lib/ai/bill/cardChat";
import ChatInput from "../ChatInput";
import ChatMessage from "../ChatMessage";
import { RetryText } from "../RetryText";
import { fileKind, type FileKind } from "./readFile";
import { AttachmentCard } from "./AttachmentCard";
import { loadCandidates } from "./billContext";
import { billGate } from "./billGate";
import { useBillRows } from "./useBillRows";
import { useBillReader } from "./useBillReader";
import { BillReadBubble } from "./BillReadBubble";
import { PasswordSheet } from "./PasswordSheet";
import { PremiumSheet } from "../premium/PremiumSheet";
import { useRefreshAiAccess } from "../premium/useAiAccess";

/** A sent file; what became of it lives in the reader's `reads[id]`. */
interface Sent {
  type: "file";
  id: string;
  name: string;
  kind: FileKind | null;
  size: number;
  preview: string | null;
}

/** A chat message about the newest card; a reply lists what it changed. */
interface Msg {
  type: "msg";
  id: string;
  role: "user" | "assistant";
  text: string;
  done?: string[];
  /** An error reply; not sent back as history. */
  error?: boolean;
  /** "Try again" sends this message again (it is not shown twice). */
  retry?: { text: string; history: { role: Msg["role"]; text: string }[] };
}

const CHAT_ERROR = {
  offline: "Needs a connection to chat.",
  busy: "Give it a minute and try again.",
  off: "Bill log is switched off for now. Try again later.",
  premium: "You're out of AI messages right now. Open Premium to see your options.",
  failed: "Couldn't reach AlloCat AI.",
} as const;

// Random, not a module counter: a hot reload or a remount reset the counter
// while the screen kept its entries, and two rows got the same key (and id).
const nextId = () => crypto.randomUUID();

function formatTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * Bill log (allocat-design chat.html?mode=bill): upload or snap a bill, or
 * upload a bank statement, and allocate what it picked up, grouped by budget
 * item. See docs/superpowers/specs/2026-12-21-bill-log-design.md.
 */
export default function BillScreen({
  onBack,
  onNew,
}: {
  onBack(): void;
  /** Clears this conversation and starts Bill log over. */
  onNew?(): void;
}) {
  const flags = useAppFlags();
  const haptic = useHaptic();
  const firstName = useFirstName();
  const rows = useBillRows();
  const context = useQuery({ queryKey: ["bill-candidates"], queryFn: loadCandidates, staleTime: 0 });
  const [sent, setSent] = useState<(Sent | Msg)[]>([]);
  const [input, setInput] = useState("");
  const [chatting, setChatting] = useState(false);
  const fmt = useFormatCurrency();
  const { code: currency } = useCurrency();
  const refreshAccess = useRefreshAiAccess();
  const [startedAt] = useState(() => new Date());
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [premiumOpen, setPremiumOpen] = useState(false);
  const reader = useBillReader({ onPremiumRequired: () => setPremiumOpen(true) });
  const { password } = reader;
  // The chat talks about the newest card; refs give the send handler today's state.
  const readsRef = useRef(reader.reads);
  readsRef.current = reader.reads;
  const sentRef = useRef(sent);
  sentRef.current = sent;
  const latestCardId = [...sent].reverse().find((e) => e.type === "file" && reader.reads[e.id]?.status === "card")?.id ?? null;

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [sent, reader.reads]);

  const gate =
    !context.isSuccess && !context.isError
      ? null
      : billGate({
          billEnabled: flags.bill_enabled,
          aiEnabled: flags.ai_enabled,
          hasPlan: !!context.data?.hasPlan,
          loadFailed: context.isError,
        });

  const say = (role: Msg["role"], text: string, done?: string[]) =>
    setSent((s) => [...s, { type: "msg", id: nextId(), role, text, done }]);

  /** A message about the newest card: Claude answers and the changes it asks for are applied here. */
  const sendChat = async () => {
    const text = input.trim();
    if (!text || chatting || !latestCardId) return;
    setInput("");
    const history = sentRef.current
      .filter((e): e is Msg => e.type === "msg" && !e.error)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));
    say("user", text);
    await askChat(text, history);
  };

  /** "Try again": the failed message goes again; its error bubble goes away. */
  const retryChat = (msg: Msg) => {
    if (!msg.retry || chatting) return;
    haptic.light();
    setSent((s) => s.filter((e) => e.id !== msg.id));
    void askChat(msg.retry.text, msg.retry.history);
  };

  const askChat = async (text: string, history: { role: Msg["role"]; text: string }[]) => {
    const cardId = latestCardId;
    const read = cardId ? readsRef.current[cardId] : undefined;
    if (!cardId || read?.status !== "card") return;
    const fail = (message: string, retryable: boolean) =>
      setSent((s) => [
        ...s,
        { type: "msg", id: nextId(), role: "assistant", text: message, error: true, retry: retryable ? { text, history } : undefined },
      ]);
    if (typeof navigator !== "undefined" && !navigator.onLine) return fail(CHAT_ERROR.offline, true);
    setChatting(true);
    const stateOf = (k: string) => rows.stateOf(`${cardId}:${k}`).state;
    const { context, aliases } = buildChatContext(read.card, stateOf, rows.madeItems);
    try {
      const res = await fetch("/api/ai/bill/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text, history, context, currency, today: toISODate(new Date()) }),
      }).catch(() => null);
      if (!res) return fail(CHAT_ERROR.offline, true);
      if (res.status === 402) {
        setPremiumOpen(true);
        return fail(CHAT_ERROR.premium, false);
      }
      if (res.status === 429) return fail(CHAT_ERROR.busy, true);
      if (res.status === 403) return fail(CHAT_ERROR.off, false);
      if (!res.ok) return fail(CHAT_ERROR.failed, true);
      const answer = (await res.json()) as BillChatReply;

      // Apply to the card as it is now (a row may have been allocated meanwhile).
      const now = readsRef.current[cardId];
      if (now?.status !== "card") return say("assistant", noEmDash(answer.reply));
      const isIdle = (k: string) => rows.stateOf(`${cardId}:${k}`).state === "idle";
      const applied = applyChatActions(now.card, answer.actions, aliases, isIdle, fmt);
      const done = [...applied.done];
      if (applied.budget) reader.chooseCycle(cardId, applied.budget);
      else if (applied.card !== now.card) {
        reader.updateCard(cardId, () => applied.card);
        for (const k of applied.retargeted) rows.retarget(`${cardId}:${k}`);
      }
      for (const key of applied.allocate) {
        const group = applied.card.groups.find((g) => g.key === key);
        if (!group) continue;
        const name = group.lines.length === 1 ? group.lines[0].description : group.name;
        done.push((await rows.allocate(cardId, applied.card, group)) ? `${name} allocated` : `${name} not allocated: pick a category on the card`);
      }
      if (done.length) haptic.success();
      say("assistant", noEmDash(answer.reply) || (done.length ? "Done." : "I couldn't change that."), done);
    } catch (error) {
      console.error("[bill] chat failed", error instanceof Error ? error.message : error);
      fail(CHAT_ERROR.failed, true);
    } finally {
      setChatting(false);
      refreshAccess();
    }
  };

  const onFiles = (list: FileList | File[] | null) => {
    for (const file of [...(list ?? [])]) {
      const kind = fileKind(file);
      const id = nextId();
      setSent((s) => [
        ...s,
        { type: "file", id, name: file.name, kind, size: file.size, preview: kind === "image" ? URL.createObjectURL(file) : null },
      ]);
      reader.read(id, file);
    }
  };

  return (
    <div className="chat-screen is-bill" data-no-ptr>
      <ChatHeader
        onBack={onBack}
        action={
          onNew && sent.length > 0 ? (
            <NewChatButton
              label="New bill log"
              disabled={reader.reading}
              onClick={() => {
                haptic.light();
                onNew();
              }}
            />
          ) : null
        }
      />

      {gate && gate !== "ok" ? (
        <div className="voice-gate">
          <span className="voice-gate-icon tone-orange">
            <Icon name="solar:bill-list-bold" />
          </span>
          <h2 className="section-title">
            {gate === "no-plan" ? "Make a budget first" : gate === "load-failed" ? "Couldn't load your budget" : "Bill log is off"}
          </h2>
          <p className="voice-gate-text">
            {gate === "no-plan"
              ? "Bill log puts what you spent into your budget items, so this cycle needs a plan."
              : gate === "load-failed"
                ? "Bill log needs your budget items. Try again."
                : "Bill log is switched off for now. Try again later."}
          </p>
          {gate === "no-plan" ? (
            <Link className="btn btn--primary" href="/budget">
              Go to Budget
            </Link>
          ) : gate === "load-failed" ? (
            <button type="button" className="btn btn--primary" onClick={() => void context.refetch()}>
              Try again
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="chat-body" ref={bodyRef} role="log" aria-live="polite" aria-label="Bill log">
            {sent.length === 0 ? (
              <div className="chat-empty">
                <ChatGreeting name={firstName}>Send me a bill or a bank statement.</ChatGreeting>
                <PromptCards
                  label="Add a bill"
                  items={[
                    {
                      id: "bill-camera",
                      icon: <Icon name="solar:camera-bold" />,
                      tone: "tone-orange",
                      title: "Take a photo",
                      text: "Snap a paper bill or receipt",
                      disabled: !gate,
                      onClick: () => {
                        haptic.light();
                        cameraRef.current?.click();
                      },
                    },
                    {
                      id: "bill-upload",
                      icon: <Icon name="solar:document-text-bold" />,
                      tone: "tone-blue",
                      title: "Upload a file",
                      text: "A photo, PDF or CSV statement",
                      disabled: !gate,
                      onClick: () => {
                        haptic.light();
                        uploadRef.current?.click();
                      },
                    },
                  ]}
                />
              </div>
            ) : (
              <p className="msg-time">
                <b>Today</b> {formatTime(startedAt)}
              </p>
            )}
            {sent.map((file) => {
              if (file.type === "msg") {
                return file.role === "user" ? (
                  <ChatMessage key={file.id} role="user" content={file.text} />
                ) : (
                  <div key={file.id} className="msg-group msg-group--in">
                    <div className="bubble bill-chat-reply">
                      <p>
                        <RetryText
                          text={file.text}
                          onRetry={file.retry && !chatting ? () => retryChat(file) : undefined}
                        />
                      </p>
                      {file.done?.length ? (
                        <ul className="bill-chat-done">
                          {file.done.map((d, i) => (
                            <li key={i}>
                              <Icon name="solar:check-circle-bold" />
                              {d}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                );
              }
              const read = reader.reads[file.id];
              return (
                <Fragment key={file.id}>
                  <div className="msg-group msg-group--out">
                    <AttachmentCard
                      name={file.name}
                      kind={file.kind}
                      size={file.size}
                      preview={file.preview}
                      status={!read || read.status === "reading" ? "reading" : read.status === "card" ? "done" : "failed"}
                    />
                  </div>
                  {read ? (
                    <BillReadBubble
                      id={file.id}
                      read={read}
                      rows={rows}
                      onChange={(change) => reader.updateCard(file.id, change)}
                    onChooseCycle={(which) => reader.chooseCycle(file.id, which)}
                    onRetry={() => {
                      haptic.light();
                      reader.retry(file.id);
                    }}
                    />
                  ) : null}
                </Fragment>
              );
            })}
            {chatting ? <ChatMessage role="assistant" content="" isStreaming /> : null}
          </div>

          <input
            ref={uploadRef}
            type="file"
            accept="image/*,application/pdf,.pdf,.csv,text/csv"
            multiple
            hidden
            onChange={(e) => {
              onFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              onFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <ChatInput
            ids={{ input: "bill-chat-input", send: "bill-chat-send" }}
            value={input}
            onChange={setInput}
            busy={chatting || !latestCardId || reader.reading}
            placeholder={latestCardId ? "Ask, or tell me what to change" : "Send a bill or statement first"}
            onSend={() => void sendChat()}
            onAttach={(files) => {
              haptic.light();
              onFiles(files);
            }}
            camera
          />
        </>
      )}

      {password ? (
        <PasswordSheet
          key={`${password.name}-${password.wrong}`}
          fileName={password.name}
          wrong={password.wrong}
          onSubmit={(v) => password.resolve(v)}
          onCancel={() => password.resolve(null)}
        />
      ) : null}
      <PremiumSheet open={premiumOpen} onOpenChange={setPremiumOpen} />
    </div>
  );
}
