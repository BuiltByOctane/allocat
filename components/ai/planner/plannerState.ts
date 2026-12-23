import type { AiChatRow } from "@/lib/db";
import type { PlannerErrorCode, PlannerEvent } from "@/lib/ai/planner/events";

/**
 * AI Planner screen state, folded from the stream's events: text streams
 * into the current assistant row, a card becomes its own row (ready to
 * Apply) and the next text starts a new row after it.
 */
export interface PlannerState {
  conversationId: string;
  rows: AiChatRow[];
  /** Assistant text row currently receiving deltas. */
  streamingId: string | null;
  status: string | null;
  error: PlannerErrorCode | null;
}

export function initialPlannerState(conversationId: string, rows: AiChatRow[]): PlannerState {
  return { conversationId, rows, streamingId: null, status: null, error: null };
}

export function applyEvent(s: PlannerState, e: PlannerEvent, newId: () => string, now: string): PlannerState {
  switch (e.type) {
    case "text": {
      // Words arriving replace the "Looking at your budget…" line.
      if (s.streamingId) {
        return {
          ...s,
          status: null,
          rows: s.rows.map((r) => (r.id === s.streamingId ? { ...r, text: r.text + e.delta } : r)),
        };
      }
      const id = newId();
      const row: AiChatRow = { id, conversationId: s.conversationId, role: "assistant", text: e.delta, card: null, cardState: null, createdAt: now };
      return { ...s, status: null, rows: [...s.rows, row], streamingId: id };
    }
    case "card": {
      const row: AiChatRow = {
        id: newId(),
        conversationId: s.conversationId,
        role: "assistant",
        text: "",
        card: e.card,
        cardState: { status: "ready" },
        createdAt: now,
      };
      return { ...s, rows: [...s.rows, row], streamingId: null };
    }
    case "status":
      return { ...s, status: e.text };
    case "done":
      return { ...s, status: null, streamingId: null };
    case "error":
      return { ...s, status: null, streamingId: null, error: e.code };
  }
}

/**
 * Budget planning: the plan token rides along with every message of the
 * seeded conversation until a card arrives, so a failed plan request can be
 * retried without spending another free try. The server caps its uses.
 */
export function planTokenFor(token: string | undefined, rows: AiChatRow[]): string | undefined {
  if (!token || rows.some((r) => r.card)) return undefined;
  return token;
}
