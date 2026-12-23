/**
 * Bill log: a bill dated before the current budget cycle (a restaurant bill
 * from last month) could go to that month's budget or to this one. The card
 * asks first; the answer re-resolves the same read lines into the chosen
 * cycle, with no second AI call. Statements keep each debit in its own cycle.
 */
import { labelForDate, type ISODate } from "@/lib/budget/period";
import type { BillCandidate, BillParse } from "./lines";
import type { LedgerMatch } from "./dedupe";
import { buildCard, type BillCard, type CycleChoice } from "./group";
import { resolveLines, type CycleItems } from "./resolve";

/** Everything a card was built from, kept so the budget choice can rebuild it. */
export interface CardSource {
  parse: BillParse;
  cycles: CycleItems[];
  candidates: BillCandidate[];
  fallback: ISODate;
  startDay: number;
  matches: Map<string, LedgerMatch>;
  today: ISODate;
}

const within = (c: CycleItems, d: ISODate) => c.start <= d && d <= c.end;
const ref = (c: CycleItems) => ({ budgetId: c.budgetId, month: c.month, year: c.year });

/** The question to ask for this document, or null (not a bill, not dated before this cycle, or no budget now). */
export function pastBillChoice(src: CardSource): CycleChoice | null {
  if (src.parse.docType !== "bill") return null;
  const current = src.cycles.find((c) => within(c, src.today));
  if (!current) return null;
  const billDate = src.parse.lines.map((l) => l.date ?? src.fallback).sort()[0] ?? src.fallback;
  if (billDate >= current.start) return null;
  const own = src.cycles.find((c) => within(c, billDate)) ?? null;
  return {
    billDate,
    own: own ? ref(own) : null,
    ownLabel: own ? { month: own.month, year: own.year } : labelForDate(billDate, src.startDay),
    current: ref(current),
  };
}

/** The card for this read: asking first for a past bill, or the answer applied. */
export function cardFor(src: CardSource, chosen: "own" | "current" | null = null): BillCard {
  const choice = pastBillChoice(src);
  const into = choice && chosen === "current" ? src.cycles.find((c) => c.budgetId === choice.current.budgetId) : undefined;
  const resolved = resolveLines(src.parse, src.cycles, src.candidates, src.fallback, src.startDay, into);
  return { ...buildCard(src.parse, resolved, src.matches), cycleChoice: choice, cycleChosen: choice ? chosen : null };
}
