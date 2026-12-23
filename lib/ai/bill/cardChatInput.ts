/**
 * Bill log chat: the card picture a request sends, read defensively on the
 * server (shapes checked, strings and lists capped).
 */
import { BILL_CHAT_LIMITS, type BillChatContext, type ChatItem, type ChatPayment, type ChatRow } from "./cardChat";

const str = (v: unknown, max: number): string | null => (typeof v === "string" ? v.slice(0, max) : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const STATES = new Set(["idle", "pending", "allocated"]);

function readPayment(raw: unknown): ChatPayment | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const id = str(p.id, 12);
  const date = str(p.date, 10);
  const description = str(p.description, 80);
  const amount = num(p.amount);
  if (!id || date === null || description === null || amount === null) return null;
  return { id, date, description, amount, canEditAmount: p.canEditAmount === true, quantity: num(p.quantity), unitPrice: num(p.unitPrice) };
}

function readRow(raw: unknown): ChatRow | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 8);
  const title = str(r.title, 80);
  const item = str(r.item, 80);
  const budget = str(r.budget, 30);
  const amount = num(r.amount);
  if (!id || title === null || item === null || budget === null || amount === null) return null;
  if (typeof r.state !== "string" || !STATES.has(r.state)) return null;
  if (!Array.isArray(r.payments)) return null;
  const payments = r.payments.map(readPayment);
  if (payments.some((p) => !p)) return null;
  return {
    id,
    title,
    item,
    newItem: r.newItem === true,
    budget,
    date: str(r.date, 10),
    amount,
    state: r.state as ChatRow["state"],
    canEditAmount: r.canEditAmount === true,
    payments: payments as ChatPayment[],
  };
}

function readItem(raw: unknown): ChatItem | null {
  if (!raw || typeof raw !== "object") return null;
  const i = raw as Record<string, unknown>;
  const id = str(i.id, 8);
  const name = str(i.name, 80);
  const category = str(i.category, 40);
  const budget = str(i.budget, 30);
  return id && name !== null && category !== null && budget !== null ? { id, name, category, budget } : null;
}

/** The card picture a request carries, checked and capped; null when it is malformed. */
export function readChatContext(raw: unknown): BillChatContext | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const doc = c.document as Record<string, unknown> | undefined;
  if (!doc || (doc.kind !== "bill" && doc.kind !== "statement")) return null;
  if (!Array.isArray(c.rows) || c.rows.length > BILL_CHAT_LIMITS.rows) return null;
  if (!Array.isArray(c.items) || c.items.length > BILL_CHAT_LIMITS.items) return null;
  const rows = c.rows.map(readRow);
  const items = c.items.map(readItem);
  if (rows.some((r) => !r) || items.some((i) => !i)) return null;
  if ((rows as ChatRow[]).reduce((s, r) => s + r.payments.length, 0) > BILL_CHAT_LIMITS.payments) return null;
  let budgetChoice: BillChatContext["budgetChoice"] = null;
  if (c.budgetChoice && typeof c.budgetChoice === "object") {
    const b = c.budgetChoice as Record<string, unknown>;
    const current = str(b.current, 30);
    const billDate = str(b.billDate, 10);
    if (!current || !billDate) return null;
    const chosen = b.chosen === "own" || b.chosen === "current" ? b.chosen : null;
    budgetChoice = { billDate, own: str(b.own, 30), current, chosen };
  }
  return {
    document: { kind: doc.kind, merchant: str(doc.merchant, 80), from: str(doc.from, 10), to: str(doc.to, 10) },
    budgetChoice,
    rows: rows as ChatRow[],
    items: items as ChatItem[],
    setApart: str(c.setApart, 400) ?? "",
  };
}

