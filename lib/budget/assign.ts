/**
 * Budget planning maths for the Budget tab. A category's total is its saved
 * amount (categories.allocated_amount), or the sum of its items' planned
 * amounts when that is larger: a plan from onboarding sets category totals
 * with blank items, while older budgets keep the two equal. Whatever the cycle
 * total has not handed to a category is "not assigned" (negative = over).
 */

/** Cycle total minus every item's planned amount. Negative when over-assigned. */
export function notAssigned(total: number, items: { planned: number }[]): number {
  return total - items.reduce((sum, item) => sum + item.planned, 0);
}

/** Cycle total minus every category's total. Negative when over-assigned. */
export function notAssignedToCategories(total: number, categories: { planned: number }[]): number {
  return notAssigned(total, categories);
}

export interface CategoryTotals {
  /** The category's total: max(saved amount, items' planned sum). */
  planned: number;
  spent: number;
  /** planned − spent; negative when overspent. */
  left: number;
  /** Share of the plan still left, 0..1 (0 when nothing is planned or overspent). */
  leftShare: number;
  /** Sum of the items' planned amounts. */
  itemsPlanned: number;
  /** Part of the category total not given to any item yet (≥ 0). */
  unplanned: number;
}

export function categoryTotals(items: { planned: number; actual: number }[], allocated = 0): CategoryTotals {
  let itemsPlanned = 0;
  let spent = 0;
  for (const item of items) {
    itemsPlanned += item.planned;
    spent += item.actual;
  }
  const planned = Math.max(Number.isFinite(allocated) ? allocated : 0, itemsPlanned);
  const left = planned - spent;
  const leftShare = planned > 0 ? Math.min(1, Math.max(0, left / planned)) : 0;
  return { planned, spent, left, leftShare, itemsPlanned, unplanned: planned - itemsPlanned };
}
