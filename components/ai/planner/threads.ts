/**
 * The Planner keeps two separate conversations on the device (IDB `ai_chat`):
 * Chat, for questions about your money (and changes by card), and Budget
 * planning, whose interview answers and plan never show up in Chat. Rows are
 * told apart by their conversation id: Budget planning ids start "plan:";
 * Chat ids (including every older one) do not.
 */
export type PlannerThread = "chat" | "plan";

const PLAN_PREFIX = "plan:";

export function newThreadId(thread: PlannerThread): string {
  return thread === "plan" ? `${PLAN_PREFIX}${crypto.randomUUID()}` : crypto.randomUUID();
}

export function inThread(conversationId: string, thread: PlannerThread): boolean {
  return conversationId.startsWith(PLAN_PREFIX) === (thread === "plan");
}

/** The latest conversation of one thread (rows sorted by createdAt), or none. */
export function threadRows<R extends { conversationId: string; createdAt: string }>(
  rows: R[],
  thread: PlannerThread,
): { conversationId: string | null; rows: R[] } {
  const mine = rows.filter((r) => inThread(r.conversationId, thread)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const conversationId = mine[mine.length - 1]?.conversationId ?? null;
  return { conversationId, rows: conversationId ? mine.filter((r) => r.conversationId === conversationId) : [] };
}
