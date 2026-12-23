"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { track } from "@/lib/analytics/client";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { uploadNote } from "@/lib/ai/bill/summary";
import type { CardState, ChangeCard } from "@/lib/ai/planner/changes";
import type { PlannerErrorCode } from "@/lib/ai/planner/events";
import ChatInput from "../ChatInput";
import ChatMessage from "../ChatMessage";
import SuggestedPrompts from "../SuggestedPrompts";
import { RetryText } from "../RetryText";
import { ChatGreeting, ChatHeader, useFirstName } from "../ChatChrome";
import { PremiumSheet } from "../premium/PremiumSheet";
import { useRefreshAiAccess } from "../premium/useAiAccess";
import { usePlanner } from "./usePlanner";
import { planTokenFor } from "./plannerState";
import { useApplyCard } from "./useApplyCard";
import { cardReducer } from "./cardState";
import { ChangeCardView } from "./ChangeCardView";
import { ReviewSheet } from "./ReviewSheet";
import type { PlannerThread } from "./threads";
import { fileKind } from "../bill/readFile";
import { AttachmentCard } from "../bill/AttachmentCard";
import { BillReadBubble } from "../bill/BillReadBubble";
import { PasswordSheet } from "../bill/PasswordSheet";
import { useBillReader } from "../bill/useBillReader";
import { useBillRows } from "../bill/useBillRows";

const ERROR_TEXT: Record<PlannerErrorCode, string> = {
  busy: "Give it a minute.",
  model: "Couldn't reach AlloCat AI.",
  premium_required: "You're out of AI messages right now. Open Premium to see your options.",
  off: "AlloCat AI is switched off for now. Try again later.",
};

/**
 * AI Planner (Chat and Budget planning): a conversation that answers from
 * your data and proposes changes as cards; nothing changes until Apply.
 * `seed` starts a new conversation with that message (Budget planning).
 * Spec: docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md (Part 2).
 */
export default function PlannerScreen({
  thread = "chat",
  seed,
  planToken,
  onBack,
  onNew,
}: {
  /** Chat (questions about your money) or Budget planning: separate conversations. */
  thread?: PlannerThread;
  /** Replaces the header's "New chat" (Budget planning starts its interview over). */
  onNew?(): void;
  seed?: string;
  /** Budget planning: lets the seeded plan request through without another free try. */
  planToken?: string;
  onBack(): void;
}) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const firstName = useFirstName();
  const refreshAccess = useRefreshAiAccess();
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [input, setInput] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const planner = usePlanner({ thread, onPremiumRequired: () => setPremiumOpen(true), onReplied: refreshAccess });
  // Chat takes a bill or statement too: read like Bill log, its card shown in
  // the conversation, and a note about it sent with the next message.
  const flags = useAppFlags();
  const canAttach = thread === "chat" && flags.bill_enabled && flags.ai_enabled;
  const billRows = useBillRows();
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const reader = useBillReader({
    onPremiumRequired: () => setPremiumOpen(true),
    onSettled: (id, read) =>
      planner.setUpload(
        id,
        read.status === "card" ? { status: "done", note: uploadNote(read.card) } : { status: "failed", note: null },
      ),
  });
  const cards = useApplyCard();
  const bodyRef = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // Budget planning: a fresh conversation that starts with the planning prompt.
  const { loaded, newChat, send } = planner;
  useEffect(() => {
    if (!seed || !loaded || seeded.current) return;
    seeded.current = true;
    void newChat().then(() => send(seed, { planToken }));
  }, [seed, planToken, loaded, newChat, send]);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [planner.rows, planner.status, reader.reads]);

  const applyCard = async (rowId: string, card: ChangeCard, edited: boolean) => {
    const row = planner.rows.find((r) => r.id === rowId);
    if (!row?.card || !row.cardState) return;
    const next = cardReducer(row.cardState, { type: "apply" });
    if (next === row.cardState) return;
    haptic.light();
    planner.setCardState(rowId, next);
    if (edited) await planner.setCard(rowId, card);
    const result: CardState = await cards.apply(card);
    planner.setCardState(rowId, result);
    if (result.status === "applied" || result.status === "partial") {
      haptic.success();
      track(edited ? "planner_card_applied_edited" : "planner_card_applied");
    } else haptic.error();
  };

  const undoCard = async (rowId: string) => {
    const row = planner.rows.find((r) => r.id === rowId);
    const state = row?.cardState;
    if (!row || !state || (state.status !== "applied" && state.status !== "partial")) return;
    planner.setCardState(rowId, { status: "undoing" });
    const result = await cards.undo(state);
    planner.setCardState(rowId, result);
    if (result.status === "undone") {
      haptic.success();
      track("planner_card_undone");
    } else haptic.error();
  };

  const empty = planner.rows.length === 0;
  const reviewRow = reviewId ? planner.rows.find((r) => r.id === reviewId && r.card && r.cardState?.status === "ready") : undefined;

  return (
    <div className="chat-screen is-planner" data-no-ptr>
      <ChatHeader
        onBack={onBack}
        action={
          !empty ? (
            <button
              type="button"
              className="chat-header-action"
              id="ai-chat-new"
              aria-label={onNew ? "Start over" : "New chat"}
              disabled={planner.streaming}
              onClick={() => {
                haptic.light();
                setInput("");
                if (onNew) onNew();
                else void planner.newChat();
              }}
            >
              <Icon name="solar:pen-new-square-linear" />
            </button>
          ) : null
        }
      />

      <div className="chat-body" ref={bodyRef} role="log" aria-live="polite" aria-label="Conversation">
        {empty && !seed ? (
          <div className="chat-empty">
            <ChatGreeting name={firstName}>
              {canAttach
                ? "Ask about your money, tell me what to change, or send a bill."
                : "Ask about your money, or tell me what to change."}
            </ChatGreeting>
            <SuggestedPrompts onSelect={(p) => void planner.send(p)} />
          </div>
        ) : (
          planner.rows.map((row) =>
            row.upload ? (
              <Fragment key={row.id}>
                <div className="msg-group msg-group--out">
                  <AttachmentCard
                    name={row.upload.name}
                    kind={row.upload.kind}
                    size={row.upload.size}
                    preview={previews[row.id] ?? null}
                    status={
                      reader.reads[row.id]?.status === "reading"
                        ? "reading"
                        : row.upload.status === "reading"
                          ? "failed"
                          : row.upload.status
                    }
                  />
                </div>
                {reader.reads[row.id] ? (
                  <BillReadBubble
                    id={row.id}
                    read={reader.reads[row.id]}
                    rows={billRows}
                    onChange={(change) => reader.updateCard(row.id, change)}
                    onChooseCycle={(which) => reader.chooseCycle(row.id, which)}
                    onRetry={() => {
                      haptic.light();
                      planner.setUpload(row.id, { status: "reading", note: null });
                      reader.retry(row.id);
                    }}
                  />
                ) : null}
              </Fragment>
            ) : row.card && row.cardState ? (
              <div key={row.id} className="msg-group msg-group--in change-card-group">
                <ChangeCardView
                  card={row.card}
                  state={row.cardState}
                  fmt={fmt}
                  edited={!!row.card.edited}
                  onReview={() => {
                    haptic.light();
                    setReviewId(row.id);
                  }}
                  onUndo={() => void undoCard(row.id)}
                />
              </div>
            ) : (
              <ChatMessage
                key={row.id}
                role={row.role}
                content={row.text}
                isStreaming={planner.streaming && row.id === planner.streamingId}
              />
            ),
          )
        )}
        {planner.status ? (
          // What AlloCat is doing ("Looking at your budget…"), inside its own bubble.
          <div className="msg-group msg-group--in">
            <div className="bubble planner-status" role="status">
              <span className="chat-typing" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span>{planner.status}</span>
            </div>
          </div>
        ) : null}
        {planner.streaming && !planner.streamingId && !planner.status ? (
          <ChatMessage role="assistant" content="" isStreaming />
        ) : null}
        {planner.error ? (
          <div className="msg-group msg-group--in">
            <div className="bubble">
              <RetryText
                text={ERROR_TEXT[planner.error]}
                onRetry={
                  planner.error === "model" && planner.canRetry && online
                    ? () => {
                        haptic.light();
                        void planner.retry();
                      }
                    : undefined
                }
              />
            </div>
          </div>
        ) : null}
      </div>

      {online ? null : <p className="planner-offline">Needs a connection. Cards you already have still apply.</p>}
      <ChatInput
        value={input}
        onChange={setInput}
        // A message waits for a file still being read, so it goes with the file's note.
        busy={planner.streaming || !online || reader.reading}
        onAttach={
          canAttach
            ? (files) => {
                haptic.light();
                for (const file of files) {
                  const kind = fileKind(file);
                  const id = planner.addUpload({ name: file.name, kind, size: file.size, status: "reading", note: null });
                  if (kind === "image") {
                    const url = URL.createObjectURL(file);
                    setPreviews((p) => ({ ...p, [id]: url }));
                  }
                  reader.read(id, file);
                }
              }
            : undefined
        }
        onSend={() => {
          const text = input;
          setInput("");
          void planner.send(text, { planToken: planTokenFor(planToken, planner.rows) });
        }}
      />
      <ReviewSheet
        card={reviewRow?.card ?? null}
        open={!!reviewRow}
        onOpenChange={(o) => {
          if (!o) setReviewId(null);
        }}
        fmt={fmt}
        onApply={(card, edited) => {
          if (reviewRow) void applyCard(reviewRow.id, card, edited);
        }}
      />
      {reader.password ? (
        <PasswordSheet
          key={`${reader.password.name}-${reader.password.wrong}`}
          fileName={reader.password.name}
          wrong={reader.password.wrong}
          onSubmit={(v) => reader.password?.resolve(v)}
          onCancel={() => reader.password?.resolve(null)}
        />
      ) : null}
      <PremiumSheet open={premiumOpen} onOpenChange={setPremiumOpen} />
    </div>
  );
}
