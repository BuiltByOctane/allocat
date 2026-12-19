import { splitEvenly, type SetupCategory } from "@/lib/budget/setupMath";
import { FIXED_CATEGORIES, type FixedCategoryName } from "@/lib/budget/fixedCategories";

/**
 * The first budget onboarding makes: the user's monthly amount split across
 * the fixed categories by a preset (Needs / Wants / Savings; Other starts at
 * 0), each category seeded with a few starter items (amounts by weight) so
 * Home's quick-log tiles have something to log against. Pure. The plan the
 * user edits on the category steps lives in planDraft.ts.
 */

export interface SplitPreset {
  id: "50-30-20" | "60-20-20" | "40-30-30";
  needs: number;
  wants: number;
  savings: number;
}

export const SPLIT_PRESETS: readonly SplitPreset[] = [
  { id: "50-30-20", needs: 50, wants: 30, savings: 20 },
  { id: "60-20-20", needs: 60, wants: 20, savings: 20 },
  { id: "40-30-30", needs: 40, wants: 30, savings: 30 },
];

export const DEFAULT_PRESET = SPLIT_PRESETS[0];

/** "50/30/20" — the preset as the user reads it. */
export function presetLabel(p: SplitPreset): string {
  return `${p.needs}/${p.wants}/${p.savings}`;
}

/** Percentage of the total each fixed category gets under a preset. */
export function presetPct(p: SplitPreset): Record<FixedCategoryName, number> {
  return { Needs: p.needs, Wants: p.wants, Savings: p.savings, Other: 0 };
}

/**
 * Split a whole-unit total by the preset: largest-remainder rounding, so the
 * parts are whole amounts that add up to exactly the total (nothing is left
 * unassigned, nothing overshoots). A non-positive total gives all zeros.
 */
export function splitTotal(total: number, preset: SplitPreset): Record<FixedCategoryName, number> {
  const whole = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
  const pct = presetPct(preset);
  const names = FIXED_CATEGORIES.map((c) => c.name);
  const weightSum = names.reduce((s, n) => s + pct[n], 0);
  const exact = names.map((n) => (weightSum > 0 ? (whole * pct[n]) / weightSum : 0));
  const parts = exact.map(Math.floor);
  let remainder = whole - parts.reduce((s, v) => s + v, 0);
  const order = exact
    .map((v, i) => ({ frac: v - Math.floor(v), i }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    parts[i] += 1;
    remainder -= 1;
  }
  return Object.fromEntries(names.map((n, i) => [n, parts[i]])) as Record<FixedCategoryName, number>;
}

/** Starter items per category (the plan's defaults before any lifestyle input). */
export const STARTER_ITEMS: Record<FixedCategoryName, readonly string[]> = {
  Needs: ["Rent / EMI", "Groceries", "Utilities", "Transport", "Insurance"],
  Wants: ["Dining Out", "Entertainment", "Shopping", "Subscriptions"],
  Savings: ["Savings"],
  Other: [],
};

/**
 * How a category's amount is shared across its starter items (relative
 * weights, aligned with STARTER_ITEMS): rent takes the biggest bite of Needs,
 * shopping of Wants. Every starter item needs one.
 */
export const STARTER_WEIGHTS: Record<FixedCategoryName, readonly number[]> = {
  Needs: [48, 20, 10, 12, 10],
  Wants: [30, 20, 35, 15],
  Savings: [100],
  Other: [],
};

/** Rounding step for suggested amounts: 3 significant digits (22,500 → 100s). */
function niceStep(whole: number): number {
  const digits = String(whole).length;
  return digits > 3 ? 10 ** (digits - 3) : 1;
}

/**
 * Split a whole-unit amount by weights into whole parts that add up to exactly
 * the amount. Every part but the heaviest is rounded to a friendly step; the
 * heaviest takes what is left, so nothing is left to assign. Falls back to
 * an even split when no weight is positive.
 */
export function weightedSplit(total: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  const whole = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
  const weightSum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (weightSum <= 0) return splitEvenly(whole, weights.length);
  const top = weights.indexOf(Math.max(...weights));
  const step = niceStep(whole);
  const parts = weights.map((w, i) =>
    i === top ? 0 : Math.round((whole * Math.max(0, w)) / weightSum / step) * step,
  );
  const rest = whole - parts.reduce((s, v) => s + v, 0);
  if (rest >= 0) {
    parts[top] = rest;
    return parts;
  }
  // Rounding never overshoots by more than the heaviest share at 3 significant
  // digits, but stay exact if it ever does: plain largest-remainder rounding.
  const exact = weights.map((w) => (whole * Math.max(0, w)) / weightSum);
  const floored = exact.map(Math.floor);
  let remainder = whole - floored.reduce((s, v) => s + v, 0);
  const order = exact.map((v, i) => ({ frac: v - Math.floor(v), i })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floored[i] += 1;
    remainder -= 1;
  }
  return floored;
}

/** Suggested amounts for a category's starter items (sum = the amount). */
export function starterItemAmounts(category: FixedCategoryName, amount: number): number[] {
  return weightedSplit(amount, STARTER_WEIGHTS[category]);
}

function slug(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** Durable identity of a starter item (`starter:<category>:<item>`) so SMS
 *  rules follow it from cycle to cycle. */
export function starterItemId(category: FixedCategoryName, name: string): string {
  return `starter:${slug(category)}:${slug(name)}`;
}

/** Server-action payload for setupBudgetPlan (onboarding runs outside the sync engine). */
export function toServerCategories(categories: SetupCategory[]) {
  return categories.map((c) => ({
    tempId: c.id,
    name: c.name,
    icon: c.icon,
    type: "misc" as const,
    allocated_amount: c.allocation,
    items: c.items.map((i) => ({
      tempId: i.id,
      name: i.name,
      planned: i.allocation,
      templateItemId: i.templateItemId ?? undefined,
    })),
  }));
}
