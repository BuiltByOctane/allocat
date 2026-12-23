import { describe, expect, it } from "vitest";
import { planCopyInto } from "./copyPlan";

describe("planCopyInto", () => {
  const source = {
    total: 60000,
    categories: [
      {
        name: "Needs",
        items: [
          { name: "Rent", planned: 20000 },
          { name: "Groceries", planned: 8000, emoji: "🛒" },
        ],
      },
      { name: "Savings", items: [{ name: "SIP", planned: 10000 }] },
      { name: "Other", items: [] },
    ],
  };

  it("updates matching items, adds missing ones and keeps the source total", () => {
    const plan = planCopyInto(source, {
      categories: [
        {
          id: "c-needs",
          name: "needs",
          items: [
            { id: "i-rent", name: " rent ", planned: 18000 },
            { id: "i-gym", name: "Gym", planned: 1500 },
          ],
        },
      ],
    });
    expect(plan.total).toBe(60000);
    expect(plan.updates).toEqual([{ itemId: "i-rent", categoryId: "c-needs", planned: 20000 }]);
    expect(plan.adds).toEqual([
      { categoryId: "c-needs", categoryName: "needs", name: "Groceries", planned: 8000, emoji: "🛒" },
      { categoryId: null, categoryName: "Savings", name: "SIP", planned: 10000, emoji: null },
    ]);
    expect(plan.newCategories).toEqual(["Savings"]);
  });

  it("skips unchanged items and never creates an empty category", () => {
    const plan = planCopyInto(source, {
      categories: [
        { id: "a", name: "Needs", items: [{ id: "r", name: "Rent", planned: 20000 }, { id: "g", name: "Groceries", planned: 8000 }] },
        { id: "b", name: "Savings", items: [{ id: "s", name: "SIP", planned: 10000 }] },
      ],
    });
    expect(plan.updates).toEqual([]);
    expect(plan.adds).toEqual([]);
    expect(plan.newCategories).toEqual([]);
  });
});
