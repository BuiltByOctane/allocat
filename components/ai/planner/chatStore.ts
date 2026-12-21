"use client";

import { getDB, type AiChatRow } from "@/lib/db";
import type { CardState, ChangeCard } from "@/lib/ai/planner/changes";

/**
 * AI Planner conversation, kept only on this device (IDB `ai_chat`, cleared
 * on sign-out). One conversation at a time: "New chat" replaces it.
 */

export async function loadConversation(): Promise<{ conversationId: string; rows: AiChatRow[] }> {
  const rows = await getDB().ai_chat.orderBy("createdAt").toArray();
  const conversationId = rows[rows.length - 1]?.conversationId ?? crypto.randomUUID();
  return { conversationId, rows: rows.filter((r) => r.conversationId === conversationId) };
}

export async function appendRow(row: AiChatRow): Promise<void> {
  await getDB().ai_chat.put(row);
}

export async function updateRowText(id: string, text: string): Promise<void> {
  await getDB().ai_chat.update(id, { text });
}

export async function updateCardState(id: string, state: CardState): Promise<void> {
  await getDB().ai_chat.update(id, { cardState: state });
}

/** The card as the user edited it in the review sheet, before applying. */
export async function updateCard(id: string, card: ChangeCard): Promise<void> {
  await getDB().ai_chat.update(id, { card });
}

/** Deletes the old conversation and returns a new id. */
export async function newConversation(): Promise<string> {
  await getDB().ai_chat.clear();
  return crypto.randomUUID();
}

/** Unsynced queue items, for the pending note. */
export async function pendingQueue() {
  const items = await getDB().sync_queue.where("status").anyOf("pending", "processing", "failed").toArray();
  return items.map((i) => ({ table: i.table, operation: i.operation, payload: i.payload, recordId: i.recordId }));
}
