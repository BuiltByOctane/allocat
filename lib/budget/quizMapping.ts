import { allocationFromPct, splitEvenly, type SetupCategory } from "@/lib/budget/setupMath";
import { FIXED_CATEGORIES, fixedCategory, type FixedCategoryName } from "@/lib/budget/fixedCategories";

/**
 * Onboarding-quiz answer → budget-plan mapping. Pure and testable (id
 * generation injected), mirroring setupMath.ts's style. The plan always uses
 * the four fixed categories (Needs, Wants, Savings, Other): the habit answer
 * sets the split, the life/treat chips name the items, the dream names the
 * plan and the savings item. Each category's amount is split evenly across its
 * items, because items carry the plan on the Budget tab.
 */

export type HabitId = "no-savings" | "bills-first" | "save-first";
export type DreamId = "emergency-fund" | "trip" | "big-purchase" | "no-stress";

export const HABIT_DEFAULT: HabitId = "bills-first";
export const DREAM_DEFAULT: DreamId = "no-stress";
export const AMOUNT_DEFAULT = 45000;

/** Anchor amounts for the Q5 amount screen (per the reviewed design doc). */
export const QUIZ_AMOUNT_ANCHORS = [25000, 45000, 70000];

export const LIFE_DEFAULT: string[] = ["rent", "groceries", "getting-to-work"];

/** Item names used when no chip fed a category. */
const NEEDS_FALLBACK = ["Rent / EMI", "Groceries", "Utilities", "Transport", "Insurance"];
const WANTS_FALLBACK = ["Dining Out", "Entertainment", "Shopping", "Subscriptions"];
export const TREAT_DEFAULT: string[] = ["food-delivery"];

/** Never let the treat/life mix squeeze Fun money below this % of the total. */
export const FUN_MONEY_FLOOR_PCT = 10;

export interface SplitRatio {
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
}

/** Q1 (habit) → split ratio. Mirrors the shipped 50/30/20 shape with two
 *  named variants either side. */
export const SPLIT_RATIOS: Record<HabitId, SplitRatio> = {
  "no-savings": { needsPct: 45, wantsPct: 35, savingsPct: 20 },
  "bills-first": { needsPct: 50, wantsPct: 30, savingsPct: 20 },
  "save-first": { needsPct: 45, wantsPct: 25, savingsPct: 30 },
};

export interface LifeChip {
  id: string;
  label: string;
  /** Must-pays seed Needs, fun money seeds Wants. */
  bucket: "must-pays" | "fun-money";
  itemName: string;
}

/** Q2 (life) chip catalogue — plain language only, never category jargon. */
export const LIFE_CHIPS: LifeChip[] = [
  { id: "rent", label: "🏠 Rent", bucket: "must-pays", itemName: "Rent / EMI" },
  { id: "food-delivery", label: "🍜 Food delivery", bucket: "fun-money", itemName: "Food Delivery" },
  { id: "getting-to-work", label: "🚇 Getting to work", bucket: "must-pays", itemName: "Transport" },
  { id: "money-for-family", label: "👨‍👩‍👧 Money for family", bucket: "must-pays", itemName: "Family Support" },
  { id: "apps-ott", label: "📱 Apps & OTT", bucket: "fun-money", itemName: "Subscriptions" },
  { id: "loan-emi", label: "💳 Loan/EMI", bucket: "must-pays", itemName: "Loan / EMI" },
  { id: "groceries", label: "🛒 Groceries", bucket: "must-pays", itemName: "Groceries" },
  { id: "self-care", label: "✂️ Haircuts & self-care", bucket: "fun-money", itemName: "Self-care" },
];

export interface TreatChip {
  id: string;
  label: string;
  itemName: string;
}

/** Q4 (treat) chip catalogue — always seeds Wants items. */
export const TREAT_CHIPS: TreatChip[] = [
  { id: "coffee", label: "☕ Coffee runs", itemName: "Coffee" },
  { id: "movies", label: "🎬 Movies & shows", itemName: "Movies & Shows" },
  { id: "food-delivery", label: "🍕 Weekend food orders", itemName: "Food Delivery" },
  { id: "gaming", label: "🎮 Gaming", itemName: "Gaming" },
  { id: "shopping", label: "🛍 A little shopping", itemName: "Shopping" },
  { id: "matches", label: "🏏 Match days out", itemName: "Sports & Matches" },
];

export interface DreamMeta {
  planName: string;
  /** Name of the Savings item the dream asks for. */
  goalLabel: string;
  /** Percentage points shaved off Wants/Needs and added to Savings. */
  goalPctBoost: number;
}

/** Q3 (dream) → plan name + goal-category emphasis. */
export const DREAM_META: Record<DreamId, DreamMeta> = {
  "emergency-fund": { planName: "The Safety Net Plan 🛟", goalLabel: "Safety net", goalPctBoost: 5 },
  trip: { planName: "The Trip Fund Plan ✈️", goalLabel: "Trip fund", goalPctBoost: 5 },
  "big-purchase": { planName: "The Big Buy Plan 🎯", goalLabel: "Big purchase fund", goalPctBoost: 5 },
  "no-stress": { planName: "Your Calm Month Plan 🐾", goalLabel: "Savings", goalPctBoost: 0 },
};

export interface ResolvedQuizAnswers {
  habit: HabitId;
  life: string[];
  dream: DreamId;
  treat: string[];
  amount: number;
}

export interface QuizPlan {
  planName: string;
  total: number;
  /** The fixed categories in order: Needs, Wants, Savings, Other (Other empty). */
  categories: SetupCategory[];
}

/**
 * Shave `boostPct` off the Wants slice (never below FUN_MONEY_FLOOR_PCT)
 * and, if that isn't enough, off Needs — then add exactly what was taken
 * to Savings. The three percentages always keep the same sum they started
 * with, so the split never silently drifts off 100%.
 */
export function applyGoalBoost(
  ratio: SplitRatio,
  boostPct: number,
  fundMoneyFloorPct: number = FUN_MONEY_FLOOR_PCT
): SplitRatio {
  if (boostPct <= 0) return ratio;
  const maxFromWants = Math.max(0, ratio.wantsPct - fundMoneyFloorPct);
  const fromWants = Math.min(boostPct, maxFromWants);
  const remaining = boostPct - fromWants;
  const fromNeeds = Math.min(remaining, Math.max(0, ratio.needsPct));
  const actualBoost = fromWants + fromNeeds;
  return {
    needsPct: ratio.needsPct - fromNeeds,
    wantsPct: ratio.wantsPct - fromWants,
    savingsPct: ratio.savingsPct + actualBoost,
  };
}

function slug(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function dedupe(names: string[]): string[] {
  return Array.from(new Set(names.filter((n) => n.trim().length > 0)));
}

/**
 * Build the named, fully-allocated budget plan the reveal screen shows.
 * `mkId` is injected for testability (same convention as setupMath.ts).
 */
export function buildPlanFromAnswers(
  answers: ResolvedQuizAnswers,
  mkId: () => string
): QuizPlan {
  const ratio = applyGoalBoost(SPLIT_RATIOS[answers.habit], DREAM_META[answers.dream].goalPctBoost);
  const dreamMeta = DREAM_META[answers.dream];

  const mustPayItems = dedupe(
    LIFE_CHIPS.filter((c) => answers.life.includes(c.id) && c.bucket === "must-pays").map(
      (c) => c.itemName
    )
  );
  const funMoneyItems = dedupe([
    ...LIFE_CHIPS.filter((c) => answers.life.includes(c.id) && c.bucket === "fun-money").map(
      (c) => c.itemName
    ),
    ...TREAT_CHIPS.filter((c) => answers.treat.includes(c.id)).map((c) => c.itemName),
  ]);

  const finalMustPayItems = mustPayItems.length > 0 ? mustPayItems : NEEDS_FALLBACK;
  const finalFunMoneyItems = funMoneyItems.length > 0 ? funMoneyItems : WANTS_FALLBACK;

  const plan: Record<FixedCategoryName, { pct: number; items: Array<{ name: string; id: string }> }> = {
    Needs: {
      pct: ratio.needsPct,
      items: finalMustPayItems.map((name) => ({ name, id: `quiz:needs:${slug(name)}` })),
    },
    Wants: {
      pct: ratio.wantsPct,
      items: finalFunMoneyItems.map((name) => ({ name, id: `quiz:wants:${slug(name)}` })),
    },
    Savings: {
      pct: ratio.savingsPct,
      items: [{ name: dreamMeta.goalLabel, id: `quiz:goal:${answers.dream}` }],
    },
    Other: { pct: 0, items: [] },
  };

  const categories: SetupCategory[] = FIXED_CATEGORIES.map((fixed) => {
    const { pct, items } = plan[fixed.name];
    const allocation = allocationFromPct(pct, answers.amount);
    const amounts = splitEvenly(allocation, items.length);
    return {
      id: mkId(),
      name: fixed.name,
      icon: fixed.emoji,
      allocationPct: pct,
      allocation,
      items: items.map((item, i) => ({
        id: mkId(),
        name: item.name,
        allocation: amounts[i],
        linkType: null,
        linkId: null,
        templateItemId: item.id,
      })),
    };
  });

  return {
    planName: dreamMeta.planName,
    total: answers.amount,
    categories,
  };
}

/**
 * Re-shape a stored quiz draft onto the fixed categories. Drafts saved before
 * the fixed categories named them "Must-pays", "Fun money" and the dream's goal
 * (in that order); those map to Needs, Wants and Savings. Category amounts
 * with no item amounts are split evenly across the items, and missing fixed
 * categories are added empty. `mkId` as above.
 */
export function draftToSetupCategories(
  draft: { categories: Array<{ name: string; icon: string | null; allocation: number; items: Array<{ name: string; allocation: number }> }> },
  mkId: () => string,
): SetupCategory[] {
  const legacy: FixedCategoryName[] = ["Needs", "Wants", "Savings"];
  const byName = new Map<FixedCategoryName, (typeof draft.categories)[number]>();
  draft.categories.forEach((c, i) => {
    const name = fixedCategory(c.name)?.name ?? legacy[i] ?? "Other";
    if (!byName.has(name)) byName.set(name, c);
  });
  return FIXED_CATEGORIES.map((fixed) => {
    const c = byName.get(fixed.name);
    const items = (c?.items ?? []).filter((i) => i.name.trim());
    const allocation = Math.max(0, c?.allocation ?? 0);
    const itemSum = items.reduce((s, i) => s + Math.max(0, i.allocation), 0);
    const amounts = itemSum > 0 ? items.map((i) => Math.max(0, i.allocation)) : splitEvenly(allocation, items.length);
    return {
      id: mkId(),
      name: fixed.name,
      icon: fixed.emoji,
      allocationPct: null,
      allocation,
      items: items.map((item, i) => ({
        id: mkId(),
        name: item.name.trim(),
        allocation: amounts[i],
        linkType: null,
        linkId: null,
        templateItemId: null,
      })),
    };
  });
}

/** Server-action payload shape for setupBudgetPlan (the onboarding save,
 *  which runs outside the sync engine). */
export function quizPlanToServerCategories(plan: QuizPlan) {
  return plan.categories.map((c) => ({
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
