"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { track } from "@/lib/analytics/client";
import { toISODate } from "@/lib/budget/period";
import type { BillParse } from "@/lib/ai/bill/lines";
import { resolveLines } from "@/lib/ai/bill/resolve";
import { cardMatches, type BillCard } from "@/lib/ai/bill/group";
import { cardFor, type CardSource } from "@/lib/ai/bill/cycleChoice";
import { BillReadError, PdfPasswordError, fileKind, readFile, type FileKind, type ReadResult } from "./readFile";
import { loadCandidates, loadCycles, loadLedger } from "./billContext";
import { useRefreshAiAccess } from "../premium/useAiAccess";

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
  failed: "Couldn't read that.",
  locked: "That PDF stayed locked, so nothing was read.",
  too_long: "That statement has too many lines to read at once. Try a shorter date range.",
  premium: "You're out of Bill log reads right now. Open Premium to see your options.",
  no_plan: "Bills go into your budget items, so this cycle needs a plan first. Make one in Budget.",
} as const;

/** What became of one sent file: still reading, a review card, or an error to show. */
export type BillRead =
  | { status: "reading"; kind: FileKind | null }
  | { status: "card"; card: BillCard; source: CardSource }
  | { status: "error"; text: string; retry: boolean };

/** Failures worth a "Try again": the same file can be read again as it is. */
const RETRYABLE = new Set<string>([ERROR.failed, ERROR.offline, ERROR.busy]);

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
 * Bill log reading, shared by the Bill log screen and Chat: reads a bill or
 * statement on the device, asks /api/ai/bill/parse, resolves the lines to
 * cycles and items, checks the ledger and builds the review card. Files are
 * read one at a time, in the order they were sent. A locked PDF asks for its
 * password through `password` (render a PasswordSheet for it).
 * See docs/superpowers/specs/2026-12-21-bill-log-design.md.
 */
export function useBillReader(opts: { onPremiumRequired(): void; onSettled?(id: string, read: BillRead): void }) {
  const { code: currency } = useCurrency();
  const haptic = useHaptic();
  const refreshAccess = useRefreshAiAccess();
  const [reads, setReads] = useState<Record<string, BillRead>>({});
  const [password, setPassword] = useState<{ name: string; wrong: boolean; resolve(v: string | null): void } | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const tokenRef = useRef<string | null>(null);
  /** Sent files by id, so a failed read can be tried again. */
  const files = useRef(new Map<string, File>());
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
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
    async (id: string, file: File) => {
      const kind = fileKind(file);
      const finish = (read: BillRead) => {
        setReads((r) => ({ ...r, [id]: read }));
        optsRef.current.onSettled?.(id, read);
      };

      try {
        if (!kind) throw new ReadFailure(ERROR.type);
        if (typeof navigator !== "undefined" && !navigator.onLine) throw new ReadFailure(ERROR.offline);
        track("bill_upload_started", { kind });

        const read = await readWithPassword(file);
        const { candidates, hasPlan } = await loadCandidates();
        if (!hasPlan) throw new ReadFailure(ERROR.no_plan);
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
        // Read in full: the next document pays for itself.
        tokenRef.current = null;
        if (parse.docType === "other" || parse.lines.length === 0) throw new ReadFailure(ERROR.other);

        const dates = parse.lines.map((l) => l.date).filter((d): d is string => !!d).sort();
        const fallback = dates[0] ?? today;
        const from = dates[0] ?? today;
        const to = dates[dates.length - 1] ?? today;
        // Up to today, so a past bill can also be offered to this cycle's budget.
        const { cycles, startDay } = await loadCycles(from, to > today ? to : today);
        const resolved = resolveLines(parse, cycles, candidates, fallback, startDay);
        const ledger = await loadLedger(from, to);
        const matches = cardMatches(parse, resolved, ledger, fallback);
        const source: CardSource = { parse, cycles, candidates, fallback, startDay, matches, today };
        finish({ status: "card", card: cardFor(source), source });
        haptic.success();
      } catch (error) {
        if (error instanceof ReadFailure && error.docToken) tokenRef.current = error.docToken;
        if (error instanceof ReadFailure && error.premium) {
          tokenRef.current = null;
          optsRef.current.onPremiumRequired();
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
        finish({ status: "error", text, retry: RETRYABLE.has(text) });
        haptic.error();
      } finally {
        refreshAccess();
      }
    },
    [currency, haptic, readWithPassword, refreshAccess],
  );

  /** Queues a file under the caller's id; its state shows in `reads[id]` at once. */
  const read = useCallback(
    (id: string, file: File) => {
      files.current.set(id, file);
      setReads((r) => ({ ...r, [id]: { status: "reading", kind: fileKind(file) } }));
      queue.current = queue.current.then(() => process(id, file));
    },
    [process],
  );

  /** "Try again" on a failed read: the same file, read again under the same id. */
  const retry = useCallback(
    (id: string) => {
      const file = files.current.get(id);
      if (file && reads[id]?.status === "error") read(id, file);
    },
    [read, reads],
  );

  /** Changes one read's card (ungroup a row, edit a payment). */
  const updateCard = useCallback((id: string, change: (card: BillCard) => BillCard) => {
    setReads((r) => {
      const cur = r[id];
      return cur?.status === "card" ? { ...r, [id]: { ...cur, card: change(cur.card) } } : r;
    });
  }, []);

  /** A past bill: rebuild its card in the budget the user picked (no new read). */
  const chooseCycle = useCallback((id: string, which: "own" | "current") => {
    setReads((r) => {
      const cur = r[id];
      return cur?.status === "card" ? { ...r, [id]: { ...cur, card: cardFor(cur.source, which) } } : r;
    });
  }, []);

  const reading = Object.values(reads).some((r) => r.status === "reading");

  return { reads, reading, read, retry, updateCard, chooseCycle, password };
}
