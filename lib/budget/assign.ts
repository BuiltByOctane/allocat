/**
 * Budget planning maths for the Budget tab. Items carry the plan: a category's
 * planned amount is the sum of its items, and whatever the cycle total has not
 * handed to an item is "not assigned" (negative = over-assigned).
 */

/** Cycle total minus every item's planned amount. Negative when over-assigned. */
export function notAssigned(total: number, items: { planned: number }[]): number {
  return total - items.reduce((sum, item) => sum + item.planned, 0);
}

export interface CategoryTotals {
  planned: number;
  spent: number;
  /** planned − spent; negative when overspent. */
  left: number;
  /** Share of the plan still left, 0..1 (0 when nothing is planned or overspent). */
  leftShare: number;
}

export function categoryTotals(items: { planned: number; actual: number }[]): CategoryTotals {
  let planned = 0;
  let spent = 0;
  for (const item of items) {
    planned += item.planned;
    spent += item.actual;
  }
  const left = planned - spent;
  const leftShare = planned > 0 ? Math.min(1, Math.max(0, left / planned)) : 0;
  return { planned, spent, left, leftShare };
}
