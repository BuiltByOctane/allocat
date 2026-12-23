import { describe, expect, it } from "vitest";
import { validateChangeSet, type OwnedData } from "./changes";

const owned: OwnedData = {
  budgets: { b1: { month: 12, year: 2026, total: 50000, empty: false }, b2: { month: 1, year: 2027, total: 0, empty: true } },
  categories: {
    needs: { budgetId: "b1", name: "Needs", total: 15000, allocated: 15000, itemsPlanned: 15000 },
    wants: { budgetId: "b1", name: "Wants", total: 12000, allocated: 12000, itemsPlanned: 1560 },
    savings: { budgetId: "b1", name: "Savings", total: 8000, allocated: 8000, itemsPlanned: 0 },
    other: { budgetId: "b1", name: "Other", total: 6000, allocated: 5000, itemsPlanned: 6000 },
  },
  items: {
    rent: { budgetId: "b1", categoryId: "needs", name: "Rent", planned: 15000, hasSpends: true },
    gym: { budgetId: "b1", categoryId: "wants", name: "Gym", planned: 1500, hasSpends: false },
    ...Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [`x${i}`, { budgetId: "b1", categoryId: "wants", name: `X${i}`, planned: 10, hasSpends: false }]),
    ),
  },
  goals: { g1: { name: "Bike", target: 90000 } },
  cycleOffsets: { 0: "b1", 1: "b2" },
};

/** A change as the model sends it: every field present, unused ones null. */
function c(over: Record<string, unknown>) {
  return {
    type: null, budgetId: null, categoryId: null, itemId: null, goalId: null, name: null, amount: null,
    planned: null, target: null, date: null, label: null, fromCategoryId: null, fromItemId: null,
    toCategoryId: null, toItemId: null, offset: null, total: null, categories: null,
    ...over,
  };
}

function run(changes: unknown[], title = "Move money") {
  return validateChangeSet({ title, changes }, owned);
}

describe("validateChangeSet", () => {
  it("rejects an unknown change type", () => {
    expect(run([c({ type: "delete_budget", budgetId: "b1" })]).ok).toBe(false);
  });

  it("rejects ids the user does not own", () => {
    const r = run([c({ type: "set_category_total", categoryId: "someone-else", amount: 100 })]);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("someone-else") });
  });

  it("rejects bad amounts", () => {
    for (const amount of [-1, 1e9, Number.NaN, "100"]) {
      expect(run([c({ type: "log_spend", itemId: "gym", amount, date: "2026-12-20", label: "Gym" })]).ok).toBe(false);
    }
    expect(run([c({ type: "log_spend", itemId: "gym", amount: 0, date: "2026-12-20", label: "Gym" })]).ok).toBe(false);
  });

  it("allows a zero total or planned amount", () => {
    expect(run([c({ type: "set_category_total", categoryId: "savings", amount: 0 })]).ok).toBe(true);
    expect(run([c({ type: "add_item", budgetId: "b1", categoryId: "wants", name: "Books", planned: 0 })]).ok).toBe(true);
  });

  it("refuses to delete an item that has spends", () => {
    expect(run([c({ type: "delete_item", itemId: "rent" })]).ok).toBe(false);
  });

  it("allows at most 5 deletes in one card", () => {
    const deletes = Array.from({ length: 6 }, (_, i) => c({ type: "delete_item", itemId: `x${i}` }));
    expect(run(deletes).ok).toBe(false);
    expect(run(deletes.slice(0, 5)).ok).toBe(true);
  });

  it("allows at most 40 changes", () => {
    const many = Array.from({ length: 41 }, () => c({ type: "set_category_total", categoryId: "wants", amount: 10 }));
    expect(run(many).ok).toBe(false);
  });

  it("refuses a plan for a cycle that already has items", () => {
    expect(run([c({ type: "plan_cycle", offset: 0, total: 1000, categories: [] })]).ok).toBe(false);
    expect(
      run([c({ type: "plan_cycle", offset: 1, total: 1000, categories: [{ name: "Needs", total: 1000, items: [{ name: "Rent", planned: 900 }] }] })]),
    ).toMatchObject({ ok: true });
  });

  it("refuses a plan with a category outside the four fixed ones", () => {
    const r = run([
      c({
        type: "plan_cycle",
        offset: 1,
        total: 1000,
        categories: [{ name: "Groceries", total: 500, items: [{ name: "Milk", planned: 200 }] }],
      }),
    ]);
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/Groceries.*Needs, Wants, Savings, Other/) });
  });

  it("gives a plan exactly the four fixed categories, in order", () => {
    const r = run([
      c({
        type: "plan_cycle",
        offset: 1,
        total: 1000,
        categories: [
          { name: "wants ", total: 200, items: [{ name: "Movies", planned: 100 }] },
          { name: "Needs", total: 300, items: [{ name: "Rent", planned: 250 }] },
          { name: "WANTS", total: 100, items: [{ name: "Cafe", planned: 50 }] },
        ],
      }),
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const plan = r.card.changes[0];
    if (plan.type !== "plan_cycle") throw new Error("expected a plan");
    expect(plan.categories).toEqual([
      { name: "Needs", total: 300, items: [{ name: "Rent", planned: 250 }] },
      { name: "Wants", total: 300, items: [{ name: "Movies", planned: 100 }, { name: "Cafe", planned: 50 }] },
      { name: "Savings", total: 0, items: [] },
      { name: "Other", total: 0, items: [] },
    ]);
  });

  it("fills before values from the user's data", () => {
    const r = run([
      c({ type: "set_category_total", categoryId: "wants", amount: 10000 }),
      c({ type: "move_money", fromCategoryId: "wants", toCategoryId: "savings", amount: 2000 }),
      c({ type: "update_goal", goalId: "g1", target: 100000 }),
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.card.changes[0]).toMatchObject({ type: "set_category_total", before: 12000 });
      expect(r.card.changes[1]).toMatchObject({
        type: "move_money",
        from: { categoryId: "wants" },
        to: { categoryId: "savings" },
        before: { from: 12000, to: 8000 },
      });
      expect(r.card.changes[2]).toMatchObject({ type: "update_goal", before: { name: "Bike", target: 90000 } });
    }
  });

  it("names what each change touches, for the card", () => {
    const r = run([
      c({ type: "set_category_total", categoryId: "wants", amount: 10000 }),
      c({ type: "move_money", fromCategoryId: "wants", toItemId: "gym", amount: 100 }),
      c({ type: "log_spend", itemId: "gym", amount: 5, date: "2026-12-20", label: "Gym" }),
    ]);
    expect(r.ok && r.card.changes.map((x) => x.display)).toEqual(["Wants", "Wants → Gym", "Gym"]);
  });

  it("refuses to move more than the source holds", () => {
    expect(run([c({ type: "move_money", fromCategoryId: "savings", toCategoryId: "wants", amount: 9000 })]).ok).toBe(false);
  });

  it("cleans names and needs a title and an ISO spend date", () => {
    const r = run([c({ type: "add_item", budgetId: "b1", categoryId: "wants", name: "new  \u2014 books", planned: 100 })]);
    expect(r.ok && r.card.changes[0]).toMatchObject({ name: expect.not.stringContaining("\u2014") });
    expect(run([c({ type: "set_category_total", categoryId: "wants", amount: 1 })], "  ").ok).toBe(false);
    expect(run([c({ type: "log_spend", itemId: "gym", amount: 5, date: "20/12/2026", label: "Gym" })]).ok).toBe(false);
  });

  it("refuses an item added to a category of another budget", () => {
    expect(run([c({ type: "add_item", budgetId: "b2", categoryId: "wants", name: "Books", planned: 1 })]).ok).toBe(false);
  });

  it("refuses a category total below what its items already plan", () => {
    expect(run([c({ type: "set_category_total", categoryId: "wants", amount: 1000 })]).ok).toBe(false);
  });

  it("moves money out of a category only from room its items don't use", () => {
    expect(run([c({ type: "move_money", fromCategoryId: "wants", toCategoryId: "savings", amount: 11000 })]).ok).toBe(false);
    expect(run([c({ type: "move_money", fromCategoryId: "wants", toCategoryId: "savings", amount: 10000 })]).ok).toBe(true);
  });

  it("refuses a card that pushes the categories past the budget total", () => {
    expect(run([c({ type: "set_category_total", categoryId: "savings", amount: 30000 })]).ok).toBe(false);
    expect(run([c({ type: "add_item", budgetId: "b1", categoryId: "savings", name: "Car", planned: 40000 })]).ok).toBe(false);
    expect(
      run([
        c({ type: "set_budget_total", budgetId: "b1", amount: 70000 }),
        c({ type: "set_category_total", categoryId: "savings", amount: 30000 }),
      ]).ok,
    ).toBe(true);
    expect(run([c({ type: "add_item", budgetId: "b1", categoryId: "savings", name: "Car", planned: 10000 })]).ok).toBe(true);
  });

  it("refuses a plan whose categories add up to more than its total", () => {
    const plan = c({ type: "plan_cycle", offset: 1, total: 1000, categories: [{ name: "Needs", total: 2000, items: [] }] });
    expect(run([plan]).ok).toBe(false);
  });

  it("remembers a category's own allocation so Undo can restore it", () => {
    const r = run([c({ type: "set_category_total", categoryId: "other", amount: 7000 })]);
    expect(r.ok && r.card.changes[0]).toMatchObject({ before: 6000, restore: 5000 });
  });
});
