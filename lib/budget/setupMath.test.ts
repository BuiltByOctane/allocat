import { describe, it, expect } from "vitest";
import { allocationFromPct, fitItemsToAllocation, splitEvenly } from "./setupMath";

describe("allocationFromPct", () => {
  it("rounds pct of total", () => {
    expect(allocationFromPct(50, 50000)).toBe(25000);
    expect(allocationFromPct(30, 99999)).toBe(30000);
  });
  it("returns 0 for null pct or non-positive total", () => {
    expect(allocationFromPct(null, 50000)).toBe(0);
    expect(allocationFromPct(50, 0)).toBe(0);
  });
});

describe("fitItemsToAllocation", () => {
  it("keeps amounts when they already fit", () => {
    expect(fitItemsToAllocation([{ planned: 100 }, { planned: 200 }], 500)).toEqual([100, 200]);
  });
  it("is a no-op when allocation is 0", () => {
    expect(fitItemsToAllocation([{ planned: 100 }], 0)).toEqual([100]);
  });
  it("scales proportionally so the sum equals the allocation", () => {
    const out = fitItemsToAllocation([{ planned: 300 }, { planned: 100 }], 200);
    expect(out.reduce((a, b) => a + b, 0)).toBe(200);
    expect(out[0]).toBeGreaterThan(out[1]);
  });
  it("largest-remainder rounding keeps the exact sum with awkward splits", () => {
    const out = fitItemsToAllocation([{ planned: 1 }, { planned: 1 }, { planned: 1 }], 2);
    expect(out.reduce((a, b) => a + b, 0)).toBe(2);
    expect(out.every((n) => n >= 0 && Number.isInteger(n))).toBe(true);
  });
  it("all-zero planned amounts stay zero even when over nothing", () => {
    expect(fitItemsToAllocation([{ planned: 0 }, { planned: 0 }], 100)).toEqual([0, 0]);
  });
});

describe("splitEvenly", () => {
  it("splits into whole parts that sum exactly", () => {
    expect(splitEvenly(10, 3)).toEqual([4, 3, 3]);
    expect(splitEvenly(9000, 2)).toEqual([4500, 4500]);
  });
  it("handles zero parts and zero total", () => {
    expect(splitEvenly(100, 0)).toEqual([]);
    expect(splitEvenly(0, 2)).toEqual([0, 0]);
  });
});
