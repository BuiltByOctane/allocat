"use client";

import { getDB, type AiChatRow } from "@/lib/db";
import type { CardState, ChangeCard } from "@/lib/ai/planner/changes";
import type { ChatUpload } from "@/lib/ai/bill/summary";
import { inThread, newThreadId, threadRows, type PlannerThread } from "./threads";

/**
 * AI Planner conversations, kept only on this device (IDB `ai_chat`, cleared
 * on sign-out). One conversation per thread (Chat, Budget planning; see
 * ./threads): "New chat" replaces that thread's conversation only.
 */

export async function loadConversation(thread: PlannerThread): Promise<{ conversationId: string; rows: AiChatRow[] }> {
  const found = threadRows(await getDB().ai_chat.toArray(), thread);
  return { conversationId: found.conversationId ?? newThreadId(thread), rows: found.rows };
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

/** A sent bill or statement once it has been read (or failed). */
export async function updateUpload(id: string, upload: ChatUpload): Promise<void> {
  await getDB().ai_chat.update(id, { upload });
}

/** Deletes this thread's old conversation (the other thread stays) and returns a new id. */
export async function newConversation(thread: PlannerThread): Promise<string> {
  const db = getDB();
  const old = (await db.ai_chat.toArray()).filter((r) => inThread(r.conversationId, thread)).map((r) => r.id);
  await db.ai_chat.bulkDelete(old);
  return newThreadId(thread);
}

/** Unsynced queue items, for the pending note. */
export async function pendingQueue() {
  const items = await getDB().sync_queue.where("status").anyOf("pending", "processing", "failed").toArray();
  return items.map((i) => ({ table: i.table, operation: i.operation, payload: i.payload, recordId: i.recordId }));
}
