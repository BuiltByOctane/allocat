import { describe, expect, it } from "vitest";
import { categoryTotals, notAssigned, notAssignedToCategories } from "./assign";

describe("notAssigned", () => {
  it("is what the total has left after the items", () => {
    expect(notAssigned(75000, [{ planned: 18000 }, { planned: 7000 }])).toBe(50000);
  });

  it("is exactly zero when everything is assigned", () => {
    expect(notAssigned(25000, [{ planned: 18000 }, { planned: 7000 }])).toBe(0);
  });

  it("goes negative when over-assigned", () => {
    expect(notAssigned(20000, [{ planned: 18000 }, { planned: 7000 }])).toBe(-5000);
  });

  it("is the whole total with no items", () => {
    expect(notAssigned(75000, [])).toBe(75000);
  });
});

describe("categoryTotals", () => {
  it("sums planned and spent and gives the share left", () => {
    expect(
      categoryTotals([
        { planned: 7000, actual: 5240 },
        { planned: 3000, actual: 760 },
      ]),
    ).toMatchObject({ planned: 10000, spent: 6000, left: 4000, leftShare: 0.4 });
  });

  it("handles an empty list", () => {
    expect(categoryTotals([])).toMatchObject({ planned: 0, spent: 0, left: 0, leftShare: 0 });
  });

  it("gives leftShare 0 when nothing is planned", () => {
    expect(categoryTotals([{ planned: 0, actual: 0 }])).toMatchObject({ planned: 0, spent: 0, left: 0, leftShare: 0 });
    expect(categoryTotals([{ planned: 0, actual: 300 }]).leftShare).toBe(0);
  });

  it("clamps an overspent category to leftShare 0 with a negative left", () => {
    const totals = categoryTotals([{ planned: 2500, actual: 2980 }]);
    expect(totals.left).toBe(-480);
    expect(totals.leftShare).toBe(0);
  });

  it("is a full share when nothing is spent", () => {
    expect(categoryTotals([{ planned: 1000, actual: 0 }]).leftShare).toBe(1);
  });
});

describe("category totals with a saved category amount", () => {
  it("uses the saved amount when items are blank (a plan from onboarding)", () => {
    const t = categoryTotals([{ planned: 0, actual: 500 }], 22500);
    expect(t).toMatchObject({ planned: 22500, spent: 500, left: 22000, itemsPlanned: 0, unplanned: 22500 });
  });

  it("uses the items' sum when it is larger than the saved amount", () => {
    expect(categoryTotals([{ planned: 3000, actual: 0 }, { planned: 2000, actual: 0 }], 4000)).toMatchObject({
      planned: 5000,
      unplanned: 0,
    });
  });

  it("matches the old behaviour when the saved amount equals the items' sum", () => {
    expect(categoryTotals([{ planned: 1000, actual: 400 }], 1000)).toMatchObject({ planned: 1000, left: 600, unplanned: 0 });
  });

  it("without a saved amount is the items' sum, as before", () => {
    expect(categoryTotals([{ planned: 700, actual: 0 }])).toMatchObject({ planned: 700, unplanned: 0 });
  });

  it("budget not assigned counts category totals, not just items", () => {
    expect(notAssignedToCategories(50000, [{ planned: 22500 }, { planned: 13500 }])).toBe(14000);
    expect(notAssignedToCategories(30000, [{ planned: 22500 }, { planned: 13500 }])).toBe(-6000);
  });
});
