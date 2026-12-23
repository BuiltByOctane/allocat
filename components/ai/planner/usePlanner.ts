"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/client";
import { toISODate } from "@/lib/budget/period";
import { noEmDash } from "@/lib/text/noEmDash";
import type { AiChatRow } from "@/lib/db";
import type { CardState, ChangeCard } from "@/lib/ai/planner/changes";
import { parseEvents, type PlannerErrorCode } from "@/lib/ai/planner/events";
import type { ChatUpload } from "@/lib/ai/bill/summary";
import { appendRow, loadConversation, newConversation, pendingQueue, updateCard, updateCardState, updateUpload } from "./chatStore";
import { summarizePending, toModelMessages } from "./pending";
import { applyEvent, initialPlannerState, type PlannerState } from "./plannerState";
import { restoreCardState } from "./cardState";
import type { PlannerThread } from "./threads";

/**
 * AI Planner conversation: kept on the device, sent to /api/ai/chat with the
 * unsynced-changes note, streamed back as events. Card state changes
 * (Apply / Undo) are saved on the row so the next message tells the model
 * what happened to the card.
 */
export function usePlanner(
  opts: { thread?: PlannerThread; onPremiumRequired?(): void; onReplied?(): void } = {},
) {
  const thread = opts.thread ?? "chat";
  const [state, setState] = useState<PlannerState>(() => initialPlannerState("", []));
  const [loaded, setLoaded] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const stateRef = useRef(state);
  const optsRef = useRef(opts);
  const abortRef = useRef<AbortController | null>(null);
  const lastOpts = useRef<{ planToken?: string } | undefined>(undefined);

  useEffect(() => {
    stateRef.current = state;
    optsRef.current = opts;
  });

  useEffect(() => {
    let cancelled = false;
    void loadConversation(thread).then(({ conversationId, rows }) => {
      if (cancelled) return;
      setState(
        initialPlannerState(
          conversationId,
          rows.map((r) => (r.cardState ? { ...r, cardState: restoreCardState(r.cardState) } : r)),
        ),
      );
      setLoaded(true);
    });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
    // A screen keeps one thread for its life; the dependency only satisfies the linter.
  }, [thread]);

  // Folds synchronously into the ref, then renders. React runs a setState
  // updater lazily, so a ref set inside one lagged behind the stream and the
  // reply saved when it ended was cut short (only its first chunks).
  const update = useCallback((fn: (s: PlannerState) => PlannerState) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  /** One request for this history (its last row is the user's message), streamed into the rows. */
  const run = useCallback(
    async (history: AiChatRow[], opts?: { planToken?: string }) => {
      const now = () => new Date().toISOString();
      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);
      const before = new Set(history.map((r) => r.id));
      try {
        const pending = summarizePending(await pendingQueue());
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: toModelMessages(history),
            pending,
            today: toISODate(new Date()),
            planToken: opts?.planToken,
          }),
          signal: controller.signal,
        });
        const fail = (code: PlannerErrorCode) => update((s) => ({ ...s, status: null, error: code }));
        if (res.status === 402) {
          fail("premium_required");
          optsRef.current.onPremiumRequired?.();
          return;
        }
        if (res.status === 429) return fail("busy");
        if (res.status === 403) return fail("off");
        if (!res.ok || !res.body) return fail("model");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let carry = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const parsed = parseEvents(decoder.decode(value, { stream: true }), carry);
          carry = parsed.carry;
          for (const e of parsed.events) {
            const event = e.type === "text" ? { ...e, delta: noEmDash(e.delta) } : e;
            update((s) => applyEvent(s, event, () => crypto.randomUUID(), now()));
          }
        }
      } catch (error) {
        if (!(error instanceof Error && error.name === "AbortError")) {
          update((s) => ({ ...s, status: null, streamingId: null, error: "model" }));
        }
      } finally {
        // Save the reply rows that arrived (text is final once the stream ends).
        for (const row of stateRef.current.rows) if (!before.has(row.id)) void appendRow(row);
        update((s) => ({ ...s, status: null, streamingId: null }));
        abortRef.current = null;
        setStreaming(false);
        optsRef.current.onReplied?.();
      }
    },
    [update],
  );

  const send = useCallback(
    async (raw: string, opts?: { planToken?: string }) => {
      const text = raw.trim();
      if (!text || abortRef.current) return;
      const now = () => new Date().toISOString();
      const userRow: AiChatRow = {
        id: crypto.randomUUID(),
        conversationId: stateRef.current.conversationId,
        role: "user",
        text,
        card: null,
        cardState: null,
        createdAt: now(),
      };
      const history = [...stateRef.current.rows, userRow];
      update((s) => ({ ...s, rows: history, error: null }));
      void appendRow(userRow);
      track("ai_chat_sent", { first_in_session: stateRef.current.rows.length === 0 });

      lastOpts.current = opts;
      await run(history, opts);
    },
    [run, update],
  );

  /**
   * "Try again" after a failed reply: the same conversation goes again, so
   * the user's message is not added twice. Only when no reply arrived.
   */
  const retry = useCallback(async () => {
    const rows = stateRef.current.rows;
    if (abortRef.current || rows[rows.length - 1]?.role !== "user") return;
    update((s) => ({ ...s, error: null }));
    await run(rows, lastOpts.current);
  }, [run, update]);

  const setCardState = useCallback(
    (rowId: string, cardState: CardState) => {
      update((s) => ({ ...s, rows: s.rows.map((r) => (r.id === rowId ? { ...r, cardState } : r)) }));
      void updateCardState(rowId, cardState);
    },
    [update],
  );

  /** Saves the reviewed (edited) card on its row before it is applied. */
  const setCard = useCallback(
    async (rowId: string, card: ChangeCard) => {
      update((s) => ({ ...s, rows: s.rows.map((r) => (r.id === rowId ? { ...r, card } : r)) }));
      await updateCard(rowId, card);
    },
    [update],
  );

  /** A bill or statement sent in the conversation: a user row the next message carries to the model. */
  const addUpload = useCallback(
    (upload: ChatUpload): string => {
      const row: AiChatRow = {
        id: crypto.randomUUID(),
        conversationId: stateRef.current.conversationId,
        role: "user",
        text: "",
        card: null,
        cardState: null,
        createdAt: new Date().toISOString(),
        upload,
      };
      update((s) => ({ ...s, rows: [...s.rows, row], error: null }));
      void appendRow(row);
      return row.id;
    },
    [update],
  );

  /** Records what became of an upload; a row cleared by New chat meanwhile is left alone. */
  const setUpload = useCallback(
    (rowId: string, patch: Partial<ChatUpload>) => {
      const cur = stateRef.current.rows.find((r) => r.id === rowId)?.upload;
      if (!cur) return;
      const upload = { ...cur, ...patch };
      update((s) => ({ ...s, rows: s.rows.map((r) => (r.id === rowId ? { ...r, upload } : r)) }));
      void updateUpload(rowId, upload);
    },
    [update],
  );

  const newChat = useCallback(async () => {
    abortRef.current?.abort();
    abortRef.current = null;
    const id = await newConversation(thread);
    setStreaming(false);
    update(() => initialPlannerState(id, []));
  }, [thread, update]);

  const last = state.rows[state.rows.length - 1];
  const canRetry = !streaming && !!state.error && last?.role === "user" && !last.upload;
  return { ...state, loaded, streaming, send, retry, canRetry, newChat, setCardState, setCard, addUpload, setUpload };
}
