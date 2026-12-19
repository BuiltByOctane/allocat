import type { SetupCategory } from "@/lib/budget/setupMath";
import { FIXED_CATEGORIES, type FixedCategoryName } from "@/lib/budget/fixedCategories";
import {
  STARTER_ITEMS,
  splitTotal,
  starterItemAmounts,
  starterItemId,
  type SplitPreset,
} from "@/lib/budget/starterPlan";

/**
 * The plan onboarding builds one category at a time (Needs → Wants → Savings,
 * then an optional Other) before it is saved. Pure - the reducer in
 * components/onboarding/useOnboarding.ts holds it; keys are passed in.
 *
 * Rules (product choices):
 * - A split category's amount is fixed by the preset. Its items fill it; what
 *   they leave is "not assigned" on the Budget tab, and a category can't move
 *   on while its items go over it.
 * - Other has no share of the split. Its items are paid from what the other
 *   categories left unassigned first; anything beyond that raises the monthly
 *   total.
 * - The saved plan follows the Budget tab's convention: a category's
 *   allocation is the sum of its items.
 */

export type SplitCategory = Exclude<FixedCategoryName, "Other">;

export const SPLIT_CATEGORIES: readonly SplitCategory[] = ["Needs", "Wants", "Savings"];

/** Ideas offered on the Other screen. */
export const OTHER_SUGGESTIONS: readonly string[] = ["Gifts", "Pets", "Subscriptions", "Medical", "Donations"];

/** Longest item name (matches Budget Edit mode). */
export const ITEM_NAME_MAX = 40;

/** Largest amount an item can hold (12 digits, like the amount fields). */
export const ITEM_AMOUNT_MAX = 999_999_999_999;

export interface DraftItem {
  /** Stable key for React and edits. */
  key: string;
  name: string;
  /** Whole units, ≥ 0. */
  amount: number;
  /** A starter suggestion: its name is fixed. User-added items are renamable. */
  suggested: boolean;
  /** Durable SMS identity (starter items only). */
  templateItemId: string | null;
}

export interface PlanDraft {
  /** The amount + preset it was built from (see draftBasis). */
  basis: string;
  /** The monthly amount the user typed. */
  total: number;
  /** Each split category's fixed amount. */
  targets: Record<SplitCategory, number>;
  items: Record<FixedCategoryName, DraftItem[]>;
}

export function draftBasis(total: number, preset: SplitPreset): string {
  return `${total}|${preset.id}`;
}

function wholeAmount(n: number): number {
  return Number.isFinite(n) ? Math.min(ITEM_AMOUNT_MAX, Math.max(0, Math.round(n))) : 0;
}

function starterItems(category: FixedCategoryName, amount: number): DraftItem[] {
  const amounts = starterItemAmounts(category, amount);
  return STARTER_ITEMS[category].map((name, i) => {
    const id = starterItemId(category, name);
    return { key: id, name, amount: amounts[i] ?? 0, suggested: true, templateItemId: id };
  });
}

/**
 * The draft for this amount + preset. An existing draft built from the same
 * basis is returned unchanged (going back to the Plan step and on again keeps
 * every edit); a new basis re-seeds Needs/Wants/Savings but keeps Other's items.
 */
export function buildPlanDraft(total: number, preset: SplitPreset, previous: PlanDraft | null = null): PlanDraft {
  const basis = draftBasis(total, preset);
  if (previous && previous.basis === basis) return previous;
  const split = splitTotal(total, preset);
  return {
    basis,
    total: Math.max(0, Math.round(total)),
    targets: { Needs: split.Needs, Wants: split.Wants, Savings: split.Savings },
    items: {
      Needs: starterItems("Needs", split.Needs),
      Wants: starterItems("Wants", split.Wants),
      Savings: starterItems("Savings", split.Savings),
      Other: previous?.items.Other ?? [],
    },
  };
}

export function itemsTotal(items: readonly DraftItem[]): number {
  return items.reduce((s, i) => s + i.amount, 0);
}

/** What a split category's items leave of its amount (negative = over). */
export function leftToAssign(draft: PlanDraft, category: SplitCategory): number {
  return draft.targets[category] - itemsTotal(draft.items[category]);
}

/** True when the category's items fit inside its amount. */
export function canContinue(draft: PlanDraft, category: SplitCategory): boolean {
  return leftToAssign(draft, category) >= 0;
}

export interface OtherFunding {
  /** Monthly amount Needs/Wants/Savings left unassigned. */
  unassigned: number;
  /** Sum of Other's items. */
  other: number;
  /** Part of Other paid from the unassigned money. */
  fromUnassigned: number;
  /** Part of Other that raises the monthly total. */
  addedToTotal: number;
  /** The monthly total that will be saved. */
  total: number;
}

/** Where Other's money comes from (unassigned first, then a bigger total). */
export function otherFunding(draft: PlanDraft, includeOther = true): OtherFunding {
  const assigned = SPLIT_CATEGORIES.reduce((s, c) => s + itemsTotal(draft.items[c]), 0);
  const unassigned = Math.max(0, draft.total - assigned);
  const other = includeOther ? itemsTotal(draft.items.Other) : 0;
  const fromUnassigned = Math.min(other, unassigned);
  const addedToTotal = other - fromUnassigned;
  return { unassigned, other, fromUnassigned, addedToTotal, total: draft.total + addedToTotal };
}

function mapItems(
  draft: PlanDraft,
  category: FixedCategoryName,
  fn: (items: DraftItem[]) => DraftItem[],
): PlanDraft {
  return { ...draft, items: { ...draft.items, [category]: fn(draft.items[category]) } };
}

/** Append a user-added item (renamable, no durable identity). */
export function addDraftItem(
  draft: PlanDraft,
  category: FixedCategoryName,
  key: string,
  name = "",
  amount = 0,
): PlanDraft {
  const item: DraftItem = {
    key,
    name: name.slice(0, ITEM_NAME_MAX),
    amount: wholeAmount(amount),
    suggested: false,
    templateItemId: null,
  };
  return mapItems(draft, category, (items) => [...items, item]);
}

export function removeDraftItem(draft: PlanDraft, category: FixedCategoryName, key: string): PlanDraft {
  return mapItems(draft, category, (items) => items.filter((i) => i.key !== key));
}

export function setDraftItemAmount(
  draft: PlanDraft,
  category: FixedCategoryName,
  key: string,
  amount: number,
): PlanDraft {
  const value = wholeAmount(amount);
  return mapItems(draft, category, (items) => items.map((i) => (i.key === key ? { ...i, amount: value } : i)));
}

/** Rename a user-added item (a suggestion's name is fixed). */
export function setDraftItemName(
  draft: PlanDraft,
  category: FixedCategoryName,
  key: string,
  name: string,
): PlanDraft {
  const value = name.slice(0, ITEM_NAME_MAX);
  return mapItems(draft, category, (items) =>
    items.map((i) => (i.key === key && !i.suggested ? { ...i, name: value } : i)),
  );
}

/** Items to save: blank names are dropped at 0, else named after the category. */
function savedItems(category: FixedCategoryName, items: readonly DraftItem[]): DraftItem[] {
  return items.flatMap((i) => {
    const name = i.name.trim();
    if (name) return [{ ...i, name }];
    return i.amount > 0 ? [{ ...i, name: `${category} item` }] : [];
  });
}

/**
 * The plan to save: the four fixed categories, each allocated the sum of its
 * items. Skipping Other keeps the category (at 0, no items) so it can be
 * filled later from the Budget tab. `total` is the monthly total to save.
 */
export function draftToPlan(
  draft: PlanDraft,
  includeOther: boolean,
  mkId: () => string,
): { total: number; categories: SetupCategory[] } {
  const { total } = otherFunding(draft, includeOther);
  const categories = FIXED_CATEGORIES.map((fixed): SetupCategory => {
    const items = fixed.name === "Other" && !includeOther ? [] : savedItems(fixed.name, draft.items[fixed.name]);
    const allocation = itemsTotal(items);
    return {
      id: mkId(),
      name: fixed.name,
      icon: fixed.emoji,
      allocation,
      allocationPct: total > 0 ? Math.round((allocation / total) * 100) : 0,
      items: items.map((i) => ({
        id: mkId(),
        name: i.name,
        allocation: i.amount,
        linkType: null,
        linkId: null,
        templateItemId: i.templateItemId,
      })),
    };
  });
  return { total, categories };
}

