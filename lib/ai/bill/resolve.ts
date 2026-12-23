/**
 * Bill log: each line goes into the budget cycle its date falls in (user
 * decision), and to that cycle's item with the matched candidate's name and
 * category. The model only ever sees item names; ids stay on the device.
 */
import { labelForDate, type ISODate } from "@/lib/budget/period";
import type { BillCandidate, BillLine, BillParse } from "./lines";

export interface CycleItems {
  budgetId: string;
  month: number;
  year: number;
  start: ISODate;
  end: ISODate;
  items: { id: string; name: string; categoryId: string; categoryName: string }[];
  categories: { id: string; name: string }[];
}

export type NotLoggedReason = "card_bill" | "self_transfer" | "reversed" | "no_savings_item" | "no_loan_item";

export interface ResolvedLine extends BillLine {
  date: ISODate;
  /** null when no budget row covers the date. */
  cycle: CycleItems | null;
  noBudgetLabel: { month: number; year: number } | null;
  /** The matched item in this line's own cycle; null means a new item. */
  itemId: string | null;
  notLogged: NotLoggedReason | null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function resolveLines(
  parse: BillParse,
  cycles: CycleItems[],
  candidates: BillCandidate[],
  fallbackDate: ISODate,
  startDay: number,
  /** Put every line in this cycle (the user chose where a past bill goes). */
  into?: CycleItems,
): ResolvedLine[] {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  return parse.lines.map((line) => {
    const date = line.date ?? fallbackDate;
    const cycle = into ?? cycles.find((c) => c.start <= date && date <= c.end) ?? null;
    const candidate = line.candidateId ? byId.get(line.candidateId) : undefined;
    const item =
      cycle && candidate
        ? cycle.items.find((i) => same(i.name, candidate.name) && same(i.categoryName, candidate.category))
        : undefined;
    // The model only sees the current and previous cycles' items, so a line
    // dated in an older cycle asks for an item that cycle may already have.
    // Reuse it by name (same category first) instead of making a duplicate.
    const newName = line.newItemName;
    const existing =
      !item && cycle && newName
        ? (cycle.items.find((i) => same(i.name, newName) && same(i.categoryName, line.category)) ??
          cycle.items.find((i) => same(i.name, newName)))
        : undefined;
    const itemId = item?.id ?? existing?.id ?? null;

    let notLogged: NotLoggedReason | null = null;
    if (line.kind === "card_bill" || line.kind === "self_transfer" || line.kind === "reversed") notLogged = line.kind;
    else if (line.kind === "investment" && !itemId) notLogged = "no_savings_item";
    else if (line.kind === "loan" && !itemId) notLogged = "no_loan_item";

    return {
      ...line,
      // A matched item this cycle lacks becomes a new item with the matched
      // name, so the lines still group together (not one item per dish).
      newItemName: line.newItemName ?? (!itemId && candidate ? candidate.name : null),
      date,
      cycle,
      noBudgetLabel: cycle ? null : labelForDate(date, startDay),
      itemId,
      notLogged,
    };
  });
}
