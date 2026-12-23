import { describe, expect, it } from "vitest";
import { DEFAULT_PRESET, SPLIT_PRESETS, STARTER_ITEMS, splitTotal, toServerCategories } from "./starterPlan";
import {
  ITEM_AMOUNT_MAX,
  SPLIT_CATEGORIES,
  addDraftItem,
  buildPlanDraft,
  canContinue,
  draftToPlan,
  leftToAssign,
  otherFunding,
  removeDraftItem,
  setDraftItemAmount,
  setDraftItemName,
  setDraftTarget,
  targetsTotal,
} from "./planDraft";

function ids() {
  let n = 0;
  return () => `id-${++n}`;
}

const sixty = SPLIT_PRESETS.find((p) => p.id === "60-20-20")!;

describe("buildPlanDraft", () => {
  it("lists the starter items with no amounts filled in", () => {
    const d = buildPlanDraft(45000, DEFAULT_PRESET);
    for (const c of SPLIT_CATEGORIES) {
      expect(d.items[c].map((i) => i.name)).toEqual([...STARTER_ITEMS[c]]);
      expect(d.items[c].every((i) => i.amount === 0)).toBe(true);
    }
  });

  it("starts each category total at its share of the split", () => {
    for (const p of SPLIT_PRESETS) {
      const d = buildPlanDraft(45001, p);
      const split = splitTotal(45001, p);
      expect(d.targets).toEqual({ Needs: split.Needs, Wants: split.Wants, Savings: split.Savings });
      expect(targetsTotal(d)).toBe(45001);
    }
  });

  it("marks suggestions with fixed names and durable ids", () => {
    const d = buildPlanDraft(45000, DEFAULT_PRESET);
    expect(d.items.Needs.every((i) => i.suggested && i.templateItemId)).toBe(true);
  });

  it("keeps every edit when the amount and preset are unchanged", () => {
    const d = setDraftTarget(setDraftItemAmount(buildPlanDraft(45000, DEFAULT_PRESET), "Needs", d0Key(), 500), "Wants", 9000);
    expect(buildPlanDraft(45000, DEFAULT_PRESET, d)).toBe(d);
  });

  it("re-seeds the split categories on a new basis but keeps Other's items", () => {
    const d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 1000);
    const next = buildPlanDraft(45000, sixty, d);
    expect(next.targets.Needs).toBe(27000);
    expect(next.items.Other).toEqual(d.items.Other);
  });
});

function d0Key() {
  return buildPlanDraft(45000, DEFAULT_PRESET).items.Needs[0].key;
}

describe("category total", () => {
  it("can be changed away from the split, whole and non-negative", () => {
    const d = buildPlanDraft(45000, DEFAULT_PRESET);
    expect(setDraftTarget(d, "Needs", 30000).targets.Needs).toBe(30000);
    expect(setDraftTarget(d, "Needs", -5).targets.Needs).toBe(0);
    expect(setDraftTarget(d, "Needs", 12.6).targets.Needs).toBe(13);
    expect(setDraftTarget(d, "Needs", 1e20).targets.Needs).toBe(ITEM_AMOUNT_MAX);
  });

  it("is what the items fill: left to assign follows it", () => {
    const d = setDraftTarget(buildPlanDraft(45000, DEFAULT_PRESET), "Needs", 10000);
    expect(leftToAssign(d, "Needs")).toBe(10000);
    const filled = setDraftItemAmount(d, "Needs", d.items.Needs[0].key, 12000);
    expect(leftToAssign(filled, "Needs")).toBe(-2000);
    expect(canContinue(filled, "Needs")).toBe(false);
  });
});

describe("editing items", () => {
  const base = buildPlanDraft(45000, DEFAULT_PRESET);

  it("a blank category has its whole total left to assign", () => {
    expect(leftToAssign(base, "Needs")).toBe(22500);
    expect(canContinue(base, "Needs")).toBe(true);
  });

  it("editing and removing items updates what is left", () => {
    const k = base.items.Needs[0].key;
    const d = setDraftItemAmount(base, "Needs", k, 12000);
    expect(leftToAssign(d, "Needs")).toBe(10500);
    expect(leftToAssign(removeDraftItem(d, "Needs", k), "Needs")).toBe(22500);
  });

  it("amounts are whole, non-negative and capped", () => {
    const k = base.items.Wants[0].key;
    expect(setDraftItemAmount(base, "Wants", k, -10).items.Wants[0].amount).toBe(0);
    expect(setDraftItemAmount(base, "Wants", k, 99.6).items.Wants[0].amount).toBe(100);
    expect(setDraftItemAmount(base, "Wants", k, 1e20).items.Wants[0].amount).toBe(ITEM_AMOUNT_MAX);
  });

  it("an added item counts toward the category and can be renamed", () => {
    const d = setDraftItemName(addDraftItem(base, "Wants", "n1", "", 700), "Wants", "n1", "Concerts");
    expect(d.items.Wants.at(-1)).toMatchObject({ name: "Concerts", amount: 700, suggested: false });
    expect(leftToAssign(d, "Wants")).toBe(13500 - 700);
  });

  it("a suggestion's name is fixed and names are capped at 40 characters", () => {
    const k = base.items.Needs[0].key;
    expect(setDraftItemName(base, "Needs", k, "x").items.Needs[0].name).toBe(STARTER_ITEMS.Needs[0]);
    const long = setDraftItemName(addDraftItem(base, "Needs", "n2"), "Needs", "n2", "a".repeat(60));
    expect(long.items.Needs.at(-1)!.name).toHaveLength(40);
  });
});

describe("otherFunding", () => {
  const base = buildPlanDraft(45000, DEFAULT_PRESET);

  it("with the split untouched nothing is unassigned, so Other raises the total", () => {
    const f = otherFunding(addDraftItem(base, "Other", "o1", "Gifts", 2000));
    expect(f).toMatchObject({ unassigned: 0, fromUnassigned: 0, addedToTotal: 2000, total: 47000 });
  });

  it("takes from money the category totals left unassigned first", () => {
    const d = addDraftItem(setDraftTarget(base, "Needs", 20000), "Other", "o1", "Pets", 4000);
    expect(otherFunding(d)).toMatchObject({ unassigned: 2500, fromUnassigned: 2500, addedToTotal: 1500, total: 46500 });
  });

  it("category totals above the monthly amount raise the total", () => {
    const d = setDraftTarget(base, "Savings", 15000);
    expect(otherFunding(d)).toMatchObject({ unassigned: 0, total: 51000 });
  });

  it("skipping Other leaves the total alone", () => {
    const d = addDraftItem(base, "Other", "o1", "Gifts", 2000);
    expect(otherFunding(d, false).total).toBe(45000);
  });
});

describe("draftToPlan", () => {
  it("saves each split category at its own total, with blank items at 0", () => {
    const d = setDraftItemAmount(setDraftTarget(buildPlanDraft(45000, DEFAULT_PRESET), "Needs", 25000), "Needs", "", 0);
    const plan = draftToPlan(d, false, ids());
    const needs = plan.categories.find((c) => c.name === "Needs")!;
    expect(needs.allocation).toBe(25000);
    expect(needs.items.map((i) => i.name)).toEqual([...STARTER_ITEMS.Needs]);
    expect(needs.items.every((i) => i.allocation === 0)).toBe(true);
    expect(plan.total).toBe(47500);
    expect(plan.categories.map((c) => c.name)).toEqual(["Needs", "Wants", "Savings", "Other"]);
  });

  it("skipped Other is kept at 0 with no items, even if items were drafted", () => {
    const d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 2000);
    const other = draftToPlan(d, false, ids()).categories.find((c) => c.name === "Other")!;
    expect(other).toMatchObject({ allocation: 0, items: [] });
  });

  it("added Other is allocated its items and raises the total", () => {
    const d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 2000);
    const plan = draftToPlan(d, true, ids());
    expect(plan.total).toBe(47000);
    expect(plan.categories.find((c) => c.name === "Other")).toMatchObject({ allocation: 2000 });
  });

  it("drops user-added blank items at 0 and names blank items that hold money", () => {
    let d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Wants", "b1");
    d = addDraftItem(d, "Wants", "b2", "", 300);
    const wants = draftToPlan(d, false, ids()).categories.find((c) => c.name === "Wants")!;
    expect(wants.items.map((i) => i.name)).toEqual([...STARTER_ITEMS.Wants, "Wants item"]);
  });

  it("maps to the setupBudgetPlan payload", () => {
    const plan = draftToPlan(buildPlanDraft(45000, DEFAULT_PRESET), false, ids());
    const server = toServerCategories(plan.categories);
    expect(server[0]).toHaveProperty("items");
    expect(server).toHaveLength(4);
  });
});

describe("custom split", () => {
  it("uses the typed category amounts as the starting totals", () => {
    const d = buildPlanDraft(45000, DEFAULT_PRESET, null, { Needs: 30000, Wants: 5000, Savings: 0 });
    expect(d.targets).toEqual({ Needs: 30000, Wants: 5000, Savings: 0 });
    expect(d.items.Needs.every((i) => i.amount === 0)).toBe(true);
  });

  it("is a different basis from the preset, and from other custom amounts", () => {
    const preset = buildPlanDraft(45000, DEFAULT_PRESET);
    const a = buildPlanDraft(45000, DEFAULT_PRESET, preset, { Needs: 1, Wants: 2, Savings: 3 });
    expect(a).not.toBe(preset);
    expect(buildPlanDraft(45000, DEFAULT_PRESET, a, { Needs: 1, Wants: 2, Savings: 3 })).toBe(a);
    expect(buildPlanDraft(45000, DEFAULT_PRESET, a, { Needs: 1, Wants: 2, Savings: 4 })).not.toBe(a);
  });

  it("custom totals above the monthly amount raise it", () => {
    const d = buildPlanDraft(45000, DEFAULT_PRESET, null, { Needs: 30000, Wants: 15000, Savings: 10000 });
    expect(otherFunding(d, false).total).toBe(55000);
  });
});
