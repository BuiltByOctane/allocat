import type { SetupCategory } from "@/lib/budget/setupMath";
import { FIXED_CATEGORIES, type FixedCategoryName } from "@/lib/budget/fixedCategories";
import {
  STARTER_ITEMS,
  splitTotal,
  starterItemId,
  type SplitPreset,
} from "@/lib/budget/starterPlan";

/**
 * The plan onboarding builds one category at a time (Needs → Wants → Savings,
 * then an optional Other) before it is saved. Pure - the reducer in
 * components/onboarding/useOnboarding.ts holds it; keys are passed in.
 *
 * Rules (product choices):
 * - Starter items are listed with no amounts; the user fills them in.
 * - A split category's total starts at its share of the preset and can be
 *   changed freely (it may differ from the percentages). Its items fill it;
 *   what they leave stays "not assigned" in that category, and a category
 *   can't move on while its items go over its total.
 * - The monthly total never drops below the amount the user typed. Category
 *   totals that add up to more raise it.
 * - Other has no share of the split. Its items are paid from what the
 *   category totals left unassigned first; anything beyond that raises the
 *   monthly total.
 * - Saved: each split category at its own total; Other at the sum of its items.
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
  /** Each split category's total (starts at the split, editable). */
  targets: Record<SplitCategory, number>;
  items: Record<FixedCategoryName, DraftItem[]>;
}

/** Category amounts the user typed on the Plan step ("Custom" split). */
export type CustomSplit = Record<SplitCategory, number>;

export function draftBasis(total: number, preset: SplitPreset, custom: CustomSplit | null = null): string {
  return custom
    ? `${total}|custom|${custom.Needs}|${custom.Wants}|${custom.Savings}`
    : `${total}|${preset.id}`;
}

function wholeAmount(n: number): number {
  return Number.isFinite(n) ? Math.min(ITEM_AMOUNT_MAX, Math.max(0, Math.round(n))) : 0;
}

/** The suggested items, with no amounts filled in. */
function starterItems(category: FixedCategoryName): DraftItem[] {
  return STARTER_ITEMS[category].map((name) => {
    const id = starterItemId(category, name);
    return { key: id, name, amount: 0, suggested: true, templateItemId: id };
  });
}

/**
 * The draft for this amount + preset. An existing draft built from the same
 * basis is returned unchanged (going back to the Plan step and on again keeps
 * every edit); a new basis re-seeds Needs/Wants/Savings but keeps Other's items.
 */
export function buildPlanDraft(
  total: number,
  preset: SplitPreset,
  previous: PlanDraft | null = null,
  custom: CustomSplit | null = null,
): PlanDraft {
  const basis = draftBasis(total, preset, custom);
  if (previous && previous.basis === basis) return previous;
  const split = splitTotal(total, preset);
  return {
    basis,
    total: Math.max(0, Math.round(total)),
    targets: custom
      ? { Needs: wholeAmount(custom.Needs), Wants: wholeAmount(custom.Wants), Savings: wholeAmount(custom.Savings) }
      : { Needs: split.Needs, Wants: split.Wants, Savings: split.Savings },
    items: {
      Needs: starterItems("Needs"),
      Wants: starterItems("Wants"),
      Savings: starterItems("Savings"),
      Other: previous?.items.Other ?? [],
    },
  };
}

/** Change a split category's total (whole, ≥ 0, capped). */
export function setDraftTarget(draft: PlanDraft, category: SplitCategory, amount: number): PlanDraft {
  return { ...draft, targets: { ...draft.targets, [category]: wholeAmount(amount) } };
}

/** Sum of the split categories' totals. */
export function targetsTotal(draft: PlanDraft): number {
  return SPLIT_CATEGORIES.reduce((s, c) => s + draft.targets[c], 0);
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
  /** Monthly amount the Needs/Wants/Savings totals leave unassigned. */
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
  const split = targetsTotal(draft);
  const base = Math.max(draft.total, split);
  const unassigned = base - split;
  const other = includeOther ? itemsTotal(draft.items.Other) : 0;
  const fromUnassigned = Math.min(other, unassigned);
  const addedToTotal = other - fromUnassigned;
  return { unassigned, other, fromUnassigned, addedToTotal, total: base + addedToTotal };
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

/** Items to save: suggestions always (blank ones at 0, ready to fill on the
 *  Budget tab); user-added rows with no name are dropped at 0, else named
 *  after the category. */
function savedItems(category: FixedCategoryName, items: readonly DraftItem[]): DraftItem[] {
  return items.flatMap((i) => {
    const name = i.name.trim();
    if (name) return [{ ...i, name }];
    return i.amount > 0 ? [{ ...i, name: `${category} item` }] : [];
  });
}

/**
 * The plan to save: the four fixed categories. Needs/Wants/Savings are
 * allocated their own totals (items inside, blank ones at 0); Other the sum of
 * its items. Skipping Other keeps the category (at 0, no items) so it can be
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
    const allocation = fixed.name === "Other" ? itemsTotal(items) : draft.targets[fixed.name as SplitCategory];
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

