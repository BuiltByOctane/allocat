import { describe, expect, it } from "vitest";
import { validateChangeSet, type OwnedData } from "./changes";

const owned: OwnedData = {
  budgets: { b1: { month: 12, year: 2026, total: 50000, empty: false }, b2: { month: 1, year: 2027, total: 0, empty: true } },
  categories: {
    wants: { budgetId: "b1", name: "Wants", total: 12000 },
    savings: { budgetId: "b1", name: "Savings", total: 8000 },
  },
  items: {
    rent: { budgetId: "b1", categoryId: "wants", name: "Rent", planned: 15000, hasSpends: true },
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
    expect(run([c({ type: "set_category_total", categoryId: "wants", amount: 0 })]).ok).toBe(true);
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
});
