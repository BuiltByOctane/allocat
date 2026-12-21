import { describe, expect, it } from "vitest";
import { canUndo, cardReducer, checkChanges, undoSteps } from "./cardState";
import type { AppliedChange, CardState, Change, OwnedData } from "@/lib/ai/planner/changes";

const idb: OwnedData = {
  budgets: { b1: { month: 12, year: 2026, total: 50000, empty: false }, b2: { month: 1, year: 2027, total: 0, empty: false } },
  categories: { wants: { budgetId: "b1", name: "Wants", total: 12000 }, savings: { budgetId: "b1", name: "Savings", total: 8000 } },
  items: { gym: { budgetId: "b1", categoryId: "wants", name: "Gym", planned: 1500, hasSpends: false } },
  goals: { g1: { name: "Bike", target: 90000 } },
  cycleOffsets: { 0: "b1", 1: "b2" },
};

describe("checkChanges", () => {
  it("skips a change whose item no longer exists", () => {
    const [r] = checkChanges([{ type: "update_item", itemId: "gone", planned: 10, before: { name: "Old", planned: 5 } }], idb);
    expect(r).toMatchObject({ status: "skip", reason: expect.stringMatching(/no longer exists/) });
  });

  it("skips a change whose amount changed since the card was made", () => {
    const [r] = checkChanges([{ type: "set_category_total", categoryId: "wants", amount: 10000, before: 11000 }], idb);
    expect(r).toMatchObject({ status: "skip", reason: expect.stringMatching(/changed since/) });
  });

  it("skips a plan for a cycle that now has items", () => {
    const plan: Change = { type: "plan_cycle", offset: 1, total: 1000, categories: [] };
    expect(checkChanges([plan], idb)[0]).toMatchObject({ status: "skip" });
  });

  it("keeps untouched changes", () => {
    const rs = checkChanges(
      [
        { type: "set_category_total", categoryId: "wants", amount: 10000, before: 12000 },
        { type: "move_money", from: { categoryId: "wants" }, to: { categoryId: "savings" }, amount: 2000, before: { from: 12000, to: 8000 } },
        { type: "add_goal", name: "Trip", target: 50000 },
      ],
      idb,
    );
    expect(rs.map((r) => r.status)).toEqual(["ok", "ok", "ok"]);
  });
});

describe("cardReducer", () => {
  const ready: CardState = { status: "ready" };

  it("applies only from ready", () => {
    const applying = cardReducer(ready, { type: "apply" });
    expect(applying).toEqual({ status: "applying" });
    expect(cardReducer(applying, { type: "apply" })).toBe(applying);
    const applied = cardReducer(applying, { type: "applied", applied: [], skipped: [] });
    expect(cardReducer(applied, { type: "apply" })).toBe(applied);
  });

  it("undoes only an applied or partial card", () => {
    expect(cardReducer(ready, { type: "undo" })).toBe(ready);
    const applied: CardState = { status: "applied", applied: [], skipped: [] };
    expect(cardReducer(applied, { type: "undo" })).toEqual({ status: "undoing" });
    const partial: CardState = { status: "partial", applied: [], error: "x" };
    expect(cardReducer(partial, { type: "undo" })).toEqual({ status: "undoing" });
    expect(cardReducer({ status: "undoing" }, { type: "undone" })).toEqual({ status: "undone" });
  });

  it("goes back to ready when nothing was written before a failure", () => {
    expect(cardReducer({ status: "applying" }, { type: "failed", applied: [], error: "x" })).toEqual({ status: "ready" });
    const one: AppliedChange[] = [{ change: { type: "add_goal", name: "A", target: 1 }, created: { goalId: "g" } }];
    expect(cardReducer({ status: "applying" }, { type: "failed", applied: one, error: "x" })).toEqual({ status: "partial", applied: one, error: "x" });
  });
});

describe("undoSteps", () => {
  it("reverses each change, last first", () => {
    const applied: AppliedChange[] = [
      { change: { type: "set_category_total", categoryId: "wants", amount: 10000, before: 12000 } },
      { change: { type: "add_item", budgetId: "b1", categoryId: "wants", name: "Books", planned: 500 }, created: { itemId: "i9" } },
      { change: { type: "log_spend", itemId: "gym", amount: 300, date: "2026-12-20", label: "Gym" }, created: { txnId: "t1" } },
      {
        change: { type: "delete_item", itemId: "x", before: { name: "Old", planned: 50, categoryId: "wants", budgetId: "b1" } },
      },
      {
        change: { type: "move_money", from: { categoryId: "wants" }, to: { itemId: "gym" }, amount: 200, before: { from: 12000, to: 1500 } },
      },
      { change: { type: "add_goal", name: "Trip", target: 5000 }, created: { goalId: "g9" } },
      { change: { type: "update_goal", goalId: "g1", target: 100000, before: { name: "Bike", target: 90000 } } },
    ];
    expect(undoSteps(applied)).toEqual([
      { type: "update_goal", goalId: "g1", name: "Bike", target: 90000 },
      { type: "delete_goal", goalId: "g9" },
      { type: "update_item", itemId: "gym", planned: 1500 },
      { type: "set_category_total", categoryId: "wants", amount: 12000 },
      { type: "add_item", budgetId: "b1", categoryId: "wants", name: "Old", planned: 50 },
      { type: "delete_spend", txnId: "t1" },
      { type: "delete_item", itemId: "i9" },
      { type: "set_category_total", categoryId: "wants", amount: 12000 },
    ]);
  });

  it("can't undo a whole new plan", () => {
    expect(canUndo([{ change: { type: "plan_cycle", offset: 1, total: 1, categories: [] } }])).toBe(false);
    expect(canUndo([{ change: { type: "add_goal", name: "A", target: 1 }, created: { goalId: "g" } }])).toBe(true);
  });
});
