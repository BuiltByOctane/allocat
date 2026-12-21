/**
 * AI Planner stream: one JSON event per SSE `data:` line. Shared by the
 * route (encode) and the client (parse).
 */
import type { ChangeCard } from "./changes";

export type PlannerErrorCode = "busy" | "model" | "premium_required" | "off";

export type PlannerEvent =
  | { type: "status"; text: string }
  | { type: "text"; delta: string }
  | { type: "card"; card: ChangeCard }
  | { type: "done" }
  | { type: "error"; code: PlannerErrorCode };

export interface PlannerMessage {
  role: "user" | "assistant";
  text: string;
}

export function encodeEvent(e: PlannerEvent): string {
  return `data: ${JSON.stringify(e)}\n\n`;
}

/** Events complete in `carry + chunk`; the unfinished tail comes back as the new carry. */
export function parseEvents(chunk: string, carry: string): { events: PlannerEvent[]; carry: string } {
  const text = carry + chunk;
  const end = text.lastIndexOf("\n\n");
  if (end === -1) return { events: [], carry: text };
  const events: PlannerEvent[] = [];
  for (const block of text.slice(0, end).split("\n\n")) {
    for (const line of block.split("\n")) {
      if (!line.startsWith("data: ")) continue;
      try {
        const e = JSON.parse(line.slice(6)) as PlannerEvent;
        if (e && typeof e === "object" && typeof e.type === "string") events.push(e);
      } catch {
        // skip malformed lines
      }
    }
  }
  return { events, carry: text.slice(end + 2) };
}
