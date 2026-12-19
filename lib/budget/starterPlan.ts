import { splitEvenly, type SetupCategory } from "@/lib/budget/setupMath";
import { FIXED_CATEGORIES, type FixedCategoryName } from "@/lib/budget/fixedCategories";

/**
 * The first budget onboarding makes: the user's monthly amount split across
 * the fixed categories by a preset (Needs / Wants / Savings; Other starts at
 * 0), each category seeded with a few starter items so Home's quick-log tiles
 * have something to log against. Pure — id generation is injected (same
 * convention as setupMath.ts).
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

function slug(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/**
 * The four fixed categories with their split and starter items, each
 * category's amount spread evenly over its items. Items carry a durable
 * `templateItemId` (`starter:<category>:<item>`) so SMS rules follow them
 * from cycle to cycle.
 */
export function buildStarterPlan(total: number, preset: SplitPreset, mkId: () => string): SetupCategory[] {
  const amounts = splitTotal(total, preset);
  const pct = presetPct(preset);
  return FIXED_CATEGORIES.map((fixed) => {
    const names = STARTER_ITEMS[fixed.name];
    const itemAmounts = splitEvenly(amounts[fixed.name], names.length);
    return {
      id: mkId(),
      name: fixed.name,
      icon: fixed.emoji,
      allocationPct: pct[fixed.name],
      allocation: amounts[fixed.name],
      items: names.map((name, i) => ({
        id: mkId(),
        name,
        allocation: itemAmounts[i],
        linkType: null,
        linkId: null,
        templateItemId: `starter:${slug(fixed.name)}:${slug(name)}`,
      })),
    };
  });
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
