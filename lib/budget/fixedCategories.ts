import type { RowTone } from "@/components/kit";
import type { SolarIconName } from "@/components/ui/Icon";

/**
 * The four fixed budget categories. Every budget created from scratch (Budget
 * tab "Start from scratch", the onboarding plan) gets exactly these, in this
 * order. Older budgets may still hold other (legacy) category names - those
 * keep working; only the guide and the tile styling key off this list.
 */
export interface FixedCategory {
  name: "Needs" | "Wants" | "Savings" | "Other";
  /** Solar glyph for tiles (string literal so the icon subset script sees it). */
  icon: SolarIconName;
  tone: RowTone;
  /** Stored in `categories.icon` (legacy surfaces read an emoji). */
  emoji: string;
}

export const FIXED_CATEGORIES: readonly FixedCategory[] = [
  { name: "Needs", icon: "solar:home-2-bold", tone: "blue", emoji: "🏠" },
  { name: "Wants", icon: "solar:bag-heart-bold", tone: "pink", emoji: "🛍️" },
  { name: "Savings", icon: "solar:safe-2-bold", tone: "green", emoji: "💰" },
  { name: "Other", icon: "solar:widget-bold", tone: "gray", emoji: "📦" },
];

export type FixedCategoryName = FixedCategory["name"];

/** The fixed category with this name (trimmed, case-insensitive), else null. */
export function fixedCategory(name: string | null | undefined): FixedCategory | null {
  const key = name?.trim().toLowerCase();
  if (!key) return null;
  return FIXED_CATEGORIES.find((c) => c.name.toLowerCase() === key) ?? null;
}

/** Position of a category in the fixed order; legacy names sort after, stable. */
export function fixedOrder(name: string): number {
  const fixed = fixedCategory(name);
  return fixed ? FIXED_CATEGORIES.indexOf(fixed) : FIXED_CATEGORIES.length;
}

/**
 * True when a budget's categories are all fixed ones (a subset is fine, e.g. an
 * old 50/30/20 budget without Other). Any legacy name, or no categories → false.
 */
export function isFixedSet(names: string[]): boolean {
  return names.length > 0 && names.every((n) => fixedCategory(n) !== null);
}
