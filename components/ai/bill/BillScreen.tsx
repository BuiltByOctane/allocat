"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/Icon";
import { ChatGreeting, ChatHeader, NewChatButton, PromptCards, useFirstName } from "../ChatChrome";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { track } from "@/lib/analytics/client";
import { toISODate } from "@/lib/budget/period";
import type { BillParse } from "@/lib/ai/bill/lines";
import { resolveLines } from "@/lib/ai/bill/resolve";
import { buildCard, cardMatches, type BillCard as Card } from "@/lib/ai/bill/group";
import { BillReadError, PdfPasswordError, fileKind, readFile, type FileKind, type ReadResult } from "./readFile";
import { AttachmentCard } from "./AttachmentCard";
import { loadCandidates, loadCycles, loadLedger } from "./billContext";
import { billGate } from "./billGate";
import { useBillRows } from "./useBillRows";
import { BillCard } from "./BillCard";
import { PasswordSheet } from "./PasswordSheet";
import { PremiumSheet } from "../premium/PremiumSheet";
import { useRefreshAiAccess } from "../premium/useAiAccess";

type Entry =
  | {
      id: string;
      type: "file";
      name: string;
      kind: FileKind | null;
      size: number;
      preview: string | null;
      status: "reading" | "done" | "failed";
    }
  | { id: string; type: "reading"; kind: FileKind | null }
  | { id: string; type: "card"; card: Card }
  | { id: string; type: "error"; text: string };

class ReadFailure extends Error {
  constructor(
    message: string,
    public premium = false,
    /** A free try's document token the server sent back with the failure. */
    public docToken?: string,
  ) {
    super(message);
  }
}

const ERROR = {
  type: "Use a photo, a PDF or a CSV file.",
  offline: "Needs a connection to read the file.",
  too_big: "That file is too big. Try a smaller one.",
  too_many_pages: "That PDF has too many pages. Try up to 30.",
  unreadable: "Couldn't read that file.",
  other: "That doesn't look like a bill or a statement.",
  busy: "Give it a minute and try again.",
  off: "Bill log is switched off for now. Try again later.",
  failed: "Couldn't read that. Try again.",
  locked: "That PDF stayed locked, so nothing was read.",
  too_long: "That statement has too many lines to read at once. Try a shorter date range.",
  premium: "Bill log is part of AlloCat Premium. Your free try is used.",
} as const;

let seq = 0;
const nextId = () => `e${++seq}`;

function formatTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * One read of the parse route; throws ReadFailure with user copy. A free
 * try's first read returns a document token that the later chunks of the
 * same document send back.
 */
async function postParse(body: Record<string, unknown>): Promise<{ parse: BillParse; docToken?: string }> {
  const res = await fetch("/api/ai/bill/parse", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!res) throw new ReadFailure(ERROR.offline);
  if (res.status === 402) throw new ReadFailure(ERROR.premium, true);
  if (res.status === 429) throw new ReadFailure(ERROR.busy);
  if (res.status === 403) throw new ReadFailure(ERROR.off);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string; docToken?: string } | null;
    const token = typeof body?.docToken === "string" ? body.docToken : undefined;
    throw new ReadFailure(body?.error === "too_long" ? ERROR.too_long : ERROR.failed, false, token);
  }
  return (await res.json()) as { parse: BillParse; docToken?: string };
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
  const { code: currency } = useCurrency();
  const fmt = useFormatCurrency();
  const haptic = useHaptic();
  const firstName = useFirstName();
  const rows = useBillRows();
  const context = useQuery({ queryKey: ["bill-candidates"], queryFn: loadCandidates, staleTime: 0 });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [startedAt] = useState(() => new Date());
  const [password, setPassword] = useState<{ name: string; wrong: boolean; resolve(v: string | null): void } | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [premiumOpen, setPremiumOpen] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const refreshAccess = useRefreshAiAccess();

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries]);

  const gate =
    !context.isSuccess && !context.isError
      ? null
      : billGate({
          billEnabled: flags.bill_enabled,
          aiEnabled: flags.ai_enabled,
          hasPlan: !!context.data?.hasPlan,
          loadFailed: context.isError,
        });

  const askPassword = (name: string, wrong: boolean) =>
    new Promise<string | null>((resolve) => setPassword({ name, wrong, resolve }));

  const readWithPassword = useCallback(async (file: File): Promise<ReadResult> => {
    let pass: string | undefined;
    for (;;) {
      try {
        return await readFile(file, pass);
      } catch (error) {
        if (!(error instanceof PdfPasswordError)) throw error;
        const next = await askPassword(file.name, error.reason === "wrong");
        setPassword(null);
        if (next === null) throw new ReadFailure(ERROR.locked);
        pass = next;
      }
    }
  }, []);

  const process = useCallback(
    async (file: File) => {
      const kind = fileKind(file);
      const fileId = nextId();
      const fileEntry: Entry = {
        id: fileId,
        type: "file",
        name: file.name,
        kind,
        size: file.size,
        preview: kind === "image" ? URL.createObjectURL(file) : null,
        status: "reading",
      };
      const readingId = nextId();
      setEntries((e) => [...e, fileEntry, { id: readingId, type: "reading", kind }]);
      const finish = (entry: Entry) =>
        setEntries((e) =>
          e.map((x) =>
            x.id === readingId
              ? entry
              : x.id === fileId && x.type === "file"
                ? { ...x, status: entry.type === "error" ? "failed" : "done" }
                : x,
          ),
        );

      try {
        if (!kind) throw new ReadFailure(ERROR.type);
        if (typeof navigator !== "undefined" && !navigator.onLine) throw new ReadFailure(ERROR.offline);
        track("bill_upload_started", { kind });

        const read = await readWithPassword(file);
        const { candidates } = await loadCandidates();
        const today = toISODate(new Date());
        const base = { candidates, currency, today };

        // A free try's token (kept from a read that failed) lets the retry through.
        const withToken = (body: Record<string, unknown>) =>
          tokenRef.current ? { ...body, docToken: tokenRef.current } : body;
        const remember = (token: string | undefined) => {
          if (token) tokenRef.current = token;
        };

        let parse: BillParse;
        if ("images" in read) {
          const got = await postParse(withToken({ ...base, images: read.images }));
          remember(got.docToken);
          parse = got.parse;
        } else {
          const parts: BillParse[] = [];
          for (const text of read.chunks) {
            const got = await postParse(withToken({ ...base, text }));
            remember(got.docToken);
            parts.push(got.parse);
          }
          parse = {
            docType: parts.find((p) => p.docType !== "other")?.docType ?? "other",
            merchant: parts.find((p) => p.merchant)?.merchant ?? null,
            lines: parts.flatMap((p, i) =>
              parts.length > 1 ? p.lines.map((l) => ({ ...l, key: `${l.key}~${i}` })) : p.lines,
            ),
          };
        }
        if (parse.docType === "other" || parse.lines.length === 0) throw new ReadFailure(ERROR.other);

        const dates = parse.lines.map((l) => l.date).filter((d): d is string => !!d).sort();
        const fallback = dates[0] ?? today;
        const from = dates[0] ?? today;
        const to = dates[dates.length - 1] ?? today;
        const { cycles, startDay } = await loadCycles(from, to);
        const resolved = resolveLines(parse, cycles, candidates, fallback, startDay);
        const ledger = await loadLedger(from, to);
        const matches = cardMatches(parse, resolved, ledger, fallback);
        finish({ id: readingId, type: "card", card: buildCard(parse, resolved, matches) });
        haptic.success();
      } catch (error) {
        if (error instanceof ReadFailure && error.docToken) tokenRef.current = error.docToken;
        if (error instanceof ReadFailure && error.premium) {
          tokenRef.current = null;
          setPremiumOpen(true);
        }
        const text =
          error instanceof ReadFailure
            ? error.message
            : error instanceof BillReadError
              ? ERROR[error.reason]
              : ERROR.failed;
        if (!(error instanceof ReadFailure) && !(error instanceof BillReadError)) {
          console.error("[bill] read failed", error instanceof Error ? error.message : error);
        }
        finish({ id: readingId, type: "error", text });
        haptic.error();
      } finally {
        refreshAccess();
      }
    },
    [currency, haptic, readWithPassword, refreshAccess],
  );

  const onFiles = (list: FileList | null) => {
    const files = [...(list ?? [])];
    for (const file of files) queue.current = queue.current.then(() => process(file));
  };

  return (
    <div className="chat-screen is-bill" data-no-ptr>
      <ChatHeader
        onBack={onBack}
        action={
          onNew && entries.length > 0 ? (
            <NewChatButton
              label="New bill log"
              disabled={entries.some((e) => e.type === "reading")}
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
            {entries.length === 0 ? (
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
            {entries.map((entry) =>
              entry.type === "file" ? (
                <div key={entry.id} className="msg-group msg-group--out">
                  <AttachmentCard
                    name={entry.name}
                    kind={entry.kind}
                    size={entry.size}
                    preview={entry.preview}
                    status={entry.status}
                  />
                </div>
              ) : entry.type === "reading" ? (
                <div key={entry.id} className="msg-group msg-group--in">
                  <div className="bubble bill-reading" role="status">
                    <span className="chat-typing" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span>
                      {entry.kind === "image"
                        ? "Reading your bill…"
                        : entry.kind === "csv"
                          ? "Reading your statement…"
                          : "Reading your file…"}
                    </span>
                  </div>
                </div>
              ) : entry.type === "error" ? (
                <div key={entry.id} className="msg-group msg-group--in">
                  <div className="bubble bill-error">
                    <Icon name="solar:danger-circle-bold" />
                    <span>{entry.text}</span>
                  </div>
                </div>
              ) : (
                <div key={entry.id} className="msg-group msg-group--in bill-card-group">
                  <BillCard
                    cardId={entry.id}
                    card={entry.card}
                    fmt={fmt}
                    stateOf={rows.stateOf}
                    categoryFor={rows.categoryFor}
                    onPickCategory={(key, id) => {
                      haptic.selection();
                      rows.setCategory(key, id);
                    }}
                    onAllocate={(group) => void rows.allocate(entry.id, entry.card, group)}
                    onAllocateAll={() => void rows.allocateAll(entry.id, entry.card)}
                    onUndo={(key) => void rows.undo(key)}
                  />
                </div>
              ),
            )}
          </div>

          <footer className="composer">
            <div className="composer-row">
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
              <button
                type="button"
                className="icon-btn composer-add"
                aria-label="Upload a bill or statement"
                disabled={!gate}
                onClick={() => {
                  haptic.light();
                  uploadRef.current?.click();
                }}
              >
                <Icon name="solar:paperclip-linear" />
              </button>
              <button
                type="button"
                className="icon-btn composer-add"
                aria-label="Take a photo of a bill"
                disabled={!gate}
                onClick={() => {
                  haptic.light();
                  cameraRef.current?.click();
                }}
              >
                <Icon name="solar:camera-linear" />
              </button>
              <span className="bill-composer-hint">Photo, PDF or CSV</span>
            </div>
          </footer>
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
