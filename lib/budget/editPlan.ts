import { fixedCategory } from "@/lib/budget/fixedCategories";
import { OTHER_SUGGESTIONS } from "@/lib/budget/planDraft";
import { STARTER_ITEMS } from "@/lib/budget/starterPlan";

/**
 * Category total rules for Budget Edit mode - the single source of them.
 *
 * A total the user typed is kept while the items fit in it. When they grow past
 * it the total grows to fit; when they shrink again it falls back. A total that
 * was never typed is always the sum of its items.
 */

/** The category total the user typed, or null when it follows the items. */
export type TypedTotal = number | null;

/** Two decimals: adding item amounts leaves float noise (0.1 + 0.2). */
function money(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Total to show and save, what typing was exceeded by, and what no item uses yet. */
export function resolveTotal(
  typed: TypedTotal,
  itemsSum: number,
): { total: number; raisedBy: number; unplanned: number } {
  const sum = money(itemsSum);
  if (typed === null) return { total: sum, raisedBy: 0, unplanned: 0 };
  const own = money(typed);
  return {
    total: Math.max(own, sum),
    raisedBy: Math.max(0, money(sum - own)),
    unplanned: Math.max(0, money(own - sum)),
  };
}

/** Budget minus the category totals; below 0 the plan is over budget. */
export function leftToAssign(budget: number, totals: readonly number[]): number {
  // `+ 0` turns -0 into 0, which would print as "-0".
  return money(budget - totals.reduce((sum, total) => sum + total, 0)) + 0;
}

/** What leaving the total box with this value means: 0 or cleared follows the items. */
export function typedFromInput(value: number): TypedTotal {
  return value > 0 ? value : null;
}

/** There is no stored flag: a saved total above its items can only have been typed. */
export function initialTyped(allocated: number, itemsSum: number): TypedTotal {
  return money(allocated) > money(itemsSum) ? allocated : null;
}

export interface KeyedRow {
  key: string;
  name: string;
}

/**
 * React and state keys for rows whose temporary id may turn into a real one
 * while the user is typing in them. A new real id takes over the key of a
 * temporary row with the same name that has just gone; anything else new is
 * its own key.
 */
export function assignKeys(
  prev: ReadonlyMap<string, KeyedRow>,
  rows: readonly { id: string; name: string }[],
): Map<string, KeyedRow> {
  const live = new Set(rows.map((r) => r.id));
  const gone = [...prev].filter(([id]) => id.startsWith("temp_") && !live.has(id)).map(([, row]) => row);
  const next = new Map<string, KeyedRow>();
  for (const { id, name } of rows) {
    const known = prev.get(id);
    if (known) {
      next.set(id, { key: known.key, name });
      continue;
    }
    const from = id.startsWith("temp_") ? -1 : gone.findIndex((row) => row.name === name);
    next.set(id, { key: from >= 0 ? gone.splice(from, 1)[0].key : id, name });
  }
  return next;
}

/** Item names to offer in an empty category, without the ones already used. */
export function suggestionsFor(category: string, usedNames: readonly string[]): string[] {
  const fixed = fixedCategory(category);
  if (!fixed) return [];
  const used = new Set(usedNames.map((name) => name.trim().toLowerCase()));
  const names = fixed.name === "Other" ? OTHER_SUGGESTIONS : STARTER_ITEMS[fixed.name];
  return names.filter((name) => !used.has(name.toLowerCase()));
}
