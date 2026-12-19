import { describe, expect, it } from "vitest";
import { DEFAULT_PRESET, SPLIT_PRESETS, STARTER_ITEMS, toServerCategories } from "./starterPlan";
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
} from "./planDraft";

function ids() {
  let n = 0;
  return () => `id-${++n}`;
}

const sixty = SPLIT_PRESETS.find((p) => p.id === "60-20-20")!;

describe("buildPlanDraft", () => {
  it("seeds each split category with its starter items, filling it exactly", () => {
    for (const p of SPLIT_PRESETS) {
      for (const total of [1, 45000, 45001, 99999, 12345678]) {
        const d = buildPlanDraft(total, p);
        for (const c of SPLIT_CATEGORIES) {
          expect(d.items[c].map((i) => i.name)).toEqual([...STARTER_ITEMS[c]]);
          expect(leftToAssign(d, c)).toBe(0);
        }
        expect(d.items.Other).toEqual([]);
        expect(d.targets.Needs + d.targets.Wants + d.targets.Savings).toBe(total);
      }
    }
  });

  it("marks suggestions with fixed names and durable ids", () => {
    const [rent] = buildPlanDraft(45000, DEFAULT_PRESET).items.Needs;
    expect(rent).toMatchObject({ name: "Rent / EMI", suggested: true, templateItemId: "starter:needs:rent-emi" });
  });

  it("keeps every edit when the amount and preset are unchanged", () => {
    let d = buildPlanDraft(45000, DEFAULT_PRESET);
    d = setDraftItemAmount(d, "Needs", d.items.Needs[0].key, 100);
    expect(buildPlanDraft(45000, DEFAULT_PRESET, d)).toBe(d);
  });

  it("re-seeds the split categories on a new basis but keeps Other's items", () => {
    let d = buildPlanDraft(45000, DEFAULT_PRESET);
    d = addDraftItem(d, "Other", "o1", "Pets", 500);
    d = removeDraftItem(d, "Needs", d.items.Needs[0].key);
    const next = buildPlanDraft(45000, sixty, d);
    expect(next.targets.Needs).toBe(27000);
    expect(next.items.Needs).toHaveLength(STARTER_ITEMS.Needs.length);
    expect(next.items.Other.map((i) => i.name)).toEqual(["Pets"]);
  });
});

describe("editing items", () => {
  const base = () => buildPlanDraft(45000, DEFAULT_PRESET); // Needs 22,500

  it("removing an item leaves its amount to assign", () => {
    const d = base();
    const rent = d.items.Needs[0];
    const next = removeDraftItem(d, "Needs", rent.key);
    expect(leftToAssign(next, "Needs")).toBe(rent.amount);
    expect(canContinue(next, "Needs")).toBe(true);
  });

  it("editing an amount updates what is left, and going over is negative", () => {
    const d = base();
    const key = d.items.Needs[1].key;
    const before = d.items.Needs[1].amount;
    expect(leftToAssign(setDraftItemAmount(d, "Needs", key, before - 1000), "Needs")).toBe(1000);
    const over = setDraftItemAmount(d, "Needs", key, before + 750);
    expect(leftToAssign(over, "Needs")).toBe(-750);
    expect(canContinue(over, "Needs")).toBe(false);
  });

  it("amounts are whole, non-negative and capped", () => {
    const d = base();
    const key = d.items.Wants[0].key;
    expect(setDraftItemAmount(d, "Wants", key, 12.6).items.Wants[0].amount).toBe(13);
    expect(setDraftItemAmount(d, "Wants", key, -5).items.Wants[0].amount).toBe(0);
    expect(setDraftItemAmount(d, "Wants", key, Number.NaN).items.Wants[0].amount).toBe(0);
    expect(setDraftItemAmount(d, "Wants", key, 1e15).items.Wants[0].amount).toBe(ITEM_AMOUNT_MAX);
  });

  it("an added item counts toward the category and can be renamed", () => {
    let d = removeDraftItem(base(), "Savings", "starter:savings:savings");
    d = addDraftItem(d, "Savings", "n1");
    expect(d.items.Savings[0]).toMatchObject({ name: "", amount: 0, suggested: false, templateItemId: null });
    d = setDraftItemAmount(d, "Savings", "n1", 4000);
    d = setDraftItemName(d, "Savings", "n1", "Emergency fund");
    expect(d.items.Savings[0].name).toBe("Emergency fund");
    expect(leftToAssign(d, "Savings")).toBe(9000 - 4000);
  });

  it("a suggestion's name is fixed", () => {
    const d = base();
    const renamed = setDraftItemName(d, "Needs", d.items.Needs[0].key, "Mortgage");
    expect(renamed.items.Needs[0].name).toBe("Rent / EMI");
  });

  it("names are capped at 40 characters", () => {
    const d = addDraftItem(base(), "Wants", "n1", "x".repeat(60));
    expect(d.items.Wants.at(-1)!.name).toHaveLength(40);
    expect(setDraftItemName(d, "Wants", "n1", "y".repeat(60)).items.Wants.at(-1)!.name).toHaveLength(40);
  });
});

describe("otherFunding", () => {
  it("with nothing unassigned, Other raises the monthly total", () => {
    const d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 1200);
    expect(otherFunding(d)).toEqual({ unassigned: 0, other: 1200, fromUnassigned: 0, addedToTotal: 1200, total: 46200 });
  });

  it("takes from unassigned money first", () => {
    let d = buildPlanDraft(45000, DEFAULT_PRESET);
    d = removeDraftItem(d, "Needs", "starter:needs:insurance"); // frees its amount
    const freed = buildPlanDraft(45000, DEFAULT_PRESET).items.Needs.find((i) => i.key === "starter:needs:insurance")!.amount;
    d = addDraftItem(d, "Other", "o1", "Pets", freed - 100);
    expect(otherFunding(d)).toMatchObject({ unassigned: freed, fromUnassigned: freed - 100, addedToTotal: 0, total: 45000 });
    d = setDraftItemAmount(d, "Other", "o1", freed + 400);
    expect(otherFunding(d)).toMatchObject({ fromUnassigned: freed, addedToTotal: 400, total: 45400 });
  });

  it("skipping Other leaves the total alone", () => {
    const d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 1200);
    expect(otherFunding(d, false)).toMatchObject({ other: 0, total: 45000 });
  });
});

describe("draftToPlan", () => {
  it("saves the four fixed categories, each allocated the sum of its items", () => {
    let d = buildPlanDraft(45000, DEFAULT_PRESET);
    d = removeDraftItem(d, "Needs", "starter:needs:insurance");
    const { total, categories } = draftToPlan(d, false, ids());
    expect(total).toBe(45000);
    expect(categories.map((c) => c.name)).toEqual(["Needs", "Wants", "Savings", "Other"]);
    const needs = categories[0];
    expect(needs.items.map((i) => i.name)).toEqual(["Rent / EMI", "Groceries", "Utilities", "Transport"]);
    expect(needs.allocation).toBe(needs.items.reduce((s, i) => s + i.allocation, 0));
    expect(needs.allocation).toBeLessThan(22500);
  });

  it("skipped Other is kept at 0 with no items, even if items were drafted", () => {
    const d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 1200);
    const other = draftToPlan(d, false, ids()).categories[3];
    expect(other).toMatchObject({ name: "Other", allocation: 0, items: [] });
  });

  it("added Other carries its items and the raised total", () => {
    let d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Other", "o1", "Gifts", 1200);
    d = addDraftItem(d, "Other", "o2", "Pets", 300);
    const { total, categories } = draftToPlan(d, true, ids());
    expect(total).toBe(46500);
    expect(categories[3]).toMatchObject({ name: "Other", allocation: 1500 });
    expect(categories[3].items.map((i) => [i.name, i.allocation, i.templateItemId])).toEqual([
      ["Gifts", 1200, null],
      ["Pets", 300, null],
    ]);
    // Never over-assigned: the categories fit the saved total.
    expect(categories.reduce((s, c) => s + c.allocation, 0)).toBeLessThanOrEqual(total);
  });

  it("drops blank items at 0 and names blank items that hold money", () => {
    let d = addDraftItem(buildPlanDraft(45000, DEFAULT_PRESET), "Wants", "n1");
    d = addDraftItem(d, "Other", "o1", "  ", 50);
    const { categories } = draftToPlan(d, true, ids());
    expect(categories[1].items).toHaveLength(STARTER_ITEMS.Wants.length);
    expect(categories[3].items.map((i) => i.name)).toEqual(["Other item"]);
  });

  it("maps to the setupBudgetPlan payload", () => {
    const d = addDraftItem(buildPlanDraft(1000, DEFAULT_PRESET), "Other", "o1", "Gifts", 10);
    const payload = toServerCategories(draftToPlan(d, true, ids()).categories);
    expect(payload).toHaveLength(4);
    expect(payload[0]).toMatchObject({ name: "Needs", icon: "🏠", type: "misc", allocated_amount: 500 });
    expect(payload[0].items[0]).toMatchObject({ name: "Rent / EMI", planned: 240, templateItemId: "starter:needs:rent-emi" });
    expect(payload[3].items[0]).toMatchObject({ name: "Gifts", planned: 10, templateItemId: undefined });
    const tempIds = payload.flatMap((c) => [c.tempId, ...c.items.map((i) => i.tempId)]);
    expect(new Set(tempIds).size).toBe(tempIds.length);
  });
});
