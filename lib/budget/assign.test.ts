import { describe, expect, it } from "vitest";
import { categoryTotals, notAssigned } from "./assign";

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
    ).toEqual({ planned: 10000, spent: 6000, left: 4000, leftShare: 0.4 });
  });

  it("handles an empty list", () => {
    expect(categoryTotals([])).toEqual({ planned: 0, spent: 0, left: 0, leftShare: 0 });
  });

  it("gives leftShare 0 when nothing is planned", () => {
    expect(categoryTotals([{ planned: 0, actual: 0 }])).toEqual({ planned: 0, spent: 0, left: 0, leftShare: 0 });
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
