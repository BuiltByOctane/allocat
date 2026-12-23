import type { AiChatRow } from "@/lib/db";
import type { PlannerMessage } from "@/lib/ai/planner/events";
import { uploadMessage } from "@/lib/ai/bill/summary";

/**
 * AI Planner: what the model is told about this device. The server reads
 * Supabase, which lags changes still in the sync queue, so the latest turn
 * carries a short list of them; and the conversation goes back as the last
 * 20 messages, with each card reduced to one line saying what happened to it
 * and each bill or statement sent in Chat to a short note of what it holds.
 */
const PENDING_MAX = 1000;
const HISTORY_WINDOW = 20;

type QueueItem = { table: string; operation: string; payload: unknown; recordId: string };

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : null;
}

function line(item: QueueItem): string {
  const p = (item.payload ?? {}) as Record<string, unknown>;
  if (item.table === "budget_items" && item.operation === "INSERT") {
    return `new item ${str(p.name) ?? "(unnamed)"} planned ${Number(p.planned) || 0} (not synced yet)`;
  }
  if (item.table === "sms_transactions" && item.operation === "INSERT") {
    return `spend ${Number(p.amount) || 0}${str(p.label) ? ` ${str(p.label)}` : ""} (not synced yet)`;
  }
  if (item.table === "budget_items" && item.operation === "PAYMENT") {
    return `spend ${Number(p.amount) || 0} on an item (not synced yet)`;
  }
  const what = item.table.replace(/_/g, " ");
  return `${item.operation.toLowerCase()} on ${what}${str(p.name) ? ` ${str(p.name)}` : ""} (not synced yet)`;
}

export function summarizePending(queue: QueueItem[]): string {
  const lines: string[] = [];
  let used = 0;
  for (let i = 0; i < queue.length; i++) {
    const l = `- ${line(queue[i])}`;
    const rest = queue.length - i;
    const tail = `- and ${rest} more`;
    if (used + l.length + 1 + tail.length + 1 > PENDING_MAX && rest > 1) {
      lines.push(tail);
      break;
    }
    lines.push(l);
    used += l.length + 1;
  }
  return lines.join("\n").slice(0, PENDING_MAX);
}

function cardLine(row: AiChatRow): string {
  const s = row.cardState?.status;
  const what = s === "applied" ? "applied" : s === "partial" ? "partly applied" : s === "undone" ? "undone" : "not applied";
  // Edited cards: the model must re-read the data instead of trusting its own numbers.
  const edited = row.card?.edited ? ", edited by the user before applying (read the data again for the new values)" : "";
  return `[Card: ${row.card?.title ?? "changes"}, ${what}${edited}]`;
}

export function toModelMessages(rows: AiChatRow[]): PlannerMessage[] {
  return rows
    .slice(-HISTORY_WINDOW)
    .map((r) => ({ role: r.role, text: r.card ? cardLine(r) : r.upload ? uploadMessage(r.upload) : r.text }))
    .filter((m) => m.text.trim());
}
