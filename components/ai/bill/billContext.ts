"use client";

import { getDB } from "@/lib/db";
import {
  getBudgetForPeriodIDB,
  getStartDayIDB,
  getStoredPeriodsIDB,
  resolvePeriodIDB,
} from "@/lib/budget/periodIDB";
import { addDays, rangeForLabel, toISODate, type ISODate } from "@/lib/budget/period";
import { BILL_LIMITS, type BillCandidate } from "@/lib/ai/bill/lines";
import type { CycleItems } from "@/lib/ai/bill/resolve";
import type { LedgerRow } from "@/lib/ai/bill/dedupe";
import { getLedgerRange } from "@/lib/actions/sms";

/**
 * Bill log: what the device knows before and after a read. The model is sent
 * item names (current and previous cycle) under short aliases; after the read
 * the lines are resolved against every stored budget their dates touch.
 */

async function cycleItems(budgetId: string): Promise<Pick<CycleItems, "items" | "categories">> {
  const db = getDB();
  const categories = await db.categories.where("budget_id").equals(budgetId).toArray();
  const items: CycleItems["items"] = [];
  for (const cat of categories) {
    const rows = await db.budget_items.where("category_id").equals(cat.id).toArray();
    for (const r of rows) items.push({ id: r.id, name: r.name, categoryId: cat.id, categoryName: cat.name });
  }
  return { items, categories: categories.map((c) => ({ id: c.id, name: c.name })) };
}

/** Item names from the current and previous cycle, deduped, as c1..cN; `hasPlan` = current cycle has a budget. */
export async function loadCandidates(): Promise<{ candidates: BillCandidate[]; hasPlan: boolean }> {
  const today = toISODate(new Date());
  const current = await resolvePeriodIDB(today);
  const previous = await resolvePeriodIDB(addDays(current.start, -1));
  const currentBudget = await getBudgetForPeriodIDB(current, today);
  const previousBudget = await getBudgetForPeriodIDB(previous, previous.start);

  const seen = new Set<string>();
  const candidates: BillCandidate[] = [];
  for (const budget of [currentBudget, previousBudget]) {
    if (!budget) continue;
    const { items } = await cycleItems(budget.id);
    for (const item of items) {
      const key = `${item.name.trim().toLowerCase()}|${item.categoryName.toLowerCase()}`;
      if (seen.has(key) || candidates.length >= BILL_LIMITS.candidates) continue;
      seen.add(key);
      candidates.push({ id: `c${candidates.length + 1}`, name: item.name, category: item.categoryName });
    }
  }
  return { candidates, hasPlan: !!currentBudget };
}

/** Every stored budget whose cycle overlaps [from, to], with its items. */
export async function loadCycles(from: ISODate, to: ISODate): Promise<{ cycles: CycleItems[]; startDay: number }> {
  const [startDay, budgets] = await Promise.all([getStartDayIDB(), getStoredPeriodsIDB()]);
  const cycles: CycleItems[] = [];
  for (const b of budgets) {
    const range = rangeForLabel({ month: b.month, year: b.year }, budgets, startDay);
    if (range.end < from || range.start > to) continue;
    cycles.push({ budgetId: b.id, month: b.month, year: b.year, start: range.start, end: range.end, ...(await cycleItems(b.id)) });
  }
  return { cycles, startDay };
}

function toLedgerRow(r: {
  id: string;
  amount: number | null;
  occurred_at: string | null;
  created_at: string | null;
  status: string | null;
  dedupe_key: string | null;
  original_amount: number | null;
  budget_item_id: string | null;
}): LedgerRow | null {
  const when = r.occurred_at ?? r.created_at;
  if (typeof r.amount !== "number" || !when) return null;
  return {
    id: r.id,
    amount: Number(r.amount),
    occurredAt: when,
    status: (r.status ?? "categorized") as LedgerRow["status"],
    dedupeKey: r.dedupe_key,
    originalAmount: r.original_amount == null ? null : Number(r.original_amount),
    budgetItemId: r.budget_item_id,
  };
}

/**
 * Ledger rows around [from, to] (one day either side): IDB, including rows
 * not synced yet, plus the server's when online (IDB keeps only the newest
 * rows on a fresh device). IDB wins on the same id.
 */
export async function loadLedger(from: ISODate, to: ISODate): Promise<LedgerRow[]> {
  const lo = new Date(`${addDays(from, -1)}T00:00:00`).toISOString();
  const hi = new Date(`${addDays(to, 2)}T00:00:00`).toISOString();
  const local = (await getDB().sms_transactions.toArray())
    .filter((r) => r.direction !== "credit")
    .map(toLedgerRow)
    .filter((r): r is LedgerRow => !!r && r.occurredAt >= lo && r.occurredAt < hi);
  let remote: LedgerRow[] = [];
  if (typeof navigator === "undefined" || navigator.onLine) {
    remote = await getLedgerRange(lo, hi).catch(() => []);
  }
  const byId = new Map(remote.map((r) => [r.id, r]));
  for (const r of local) byId.set(r.id, r);
  return [...byId.values()];
}
