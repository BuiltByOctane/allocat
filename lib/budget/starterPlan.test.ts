import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESET,
  SPLIT_PRESETS,
  STARTER_ITEMS,
  STARTER_WEIGHTS,
  presetLabel,
  splitTotal,
  starterItemAmounts,
  starterItemId,
  weightedSplit,
} from "./starterPlan";

const sum = (o: Record<string, number>) => Object.values(o).reduce((s, v) => s + v, 0);

describe("SPLIT_PRESETS", () => {
  it("each preset adds up to 100%", () => {
    for (const p of SPLIT_PRESETS) expect(p.needs + p.wants + p.savings).toBe(100);
  });

  it("defaults to 50/30/20", () => {
    expect(presetLabel(DEFAULT_PRESET)).toBe("50/30/20");
  });
});

describe("splitTotal", () => {
  it("splits a round total exactly", () => {
    expect(splitTotal(45000, DEFAULT_PRESET)).toEqual({ Needs: 22500, Wants: 13500, Savings: 9000, Other: 0 });
  });

  it("every preset sums to the total, with no remainder left unassigned", () => {
    for (const p of SPLIT_PRESETS) {
      for (const total of [1, 7, 99, 101, 12345, 45001, 999999, 12345678]) {
        const parts = splitTotal(total, p);
        expect(sum(parts)).toBe(total);
        expect(Object.values(parts).every((v) => Number.isInteger(v) && v >= 0)).toBe(true);
        expect(parts.Other).toBe(0);
      }
    }
  });

  it("gives the leftover unit to the largest fraction", () => {
    // 7 at 50/30/20 → 3.5 / 2.1 / 1.4 → Needs gets the spare unit.
    expect(splitTotal(7, DEFAULT_PRESET)).toEqual({ Needs: 4, Wants: 2, Savings: 1, Other: 0 });
  });

  it("is all zeros for a zero, negative or invalid total", () => {
    for (const total of [0, -500, Number.NaN]) {
      expect(splitTotal(total, DEFAULT_PRESET)).toEqual({ Needs: 0, Wants: 0, Savings: 0, Other: 0 });
    }
  });

  it("rounds a fractional total to whole units first", () => {
    expect(sum(splitTotal(100.6, DEFAULT_PRESET))).toBe(101);
  });
});

describe("starter weights", () => {
  it("every starter item has a weight", () => {
    for (const name of Object.keys(STARTER_ITEMS) as (keyof typeof STARTER_ITEMS)[]) {
      expect(STARTER_WEIGHTS[name]).toHaveLength(STARTER_ITEMS[name].length);
    }
  });

  it("rent / EMI takes the largest share of Needs", () => {
    const amounts = starterItemAmounts("Needs", 22500);
    expect(amounts[0]).toBe(Math.max(...amounts));
    expect(amounts).toEqual([10700, 4500, 2300, 2700, 2300]);
  });

  it("default amounts sum exactly to the category amount (nothing left to assign)", () => {
    const totals = [0, 1, 3, 7, 99, 101, 999, 1001, 9000, 13500, 22500, 45001, 123457, 9999999, 999999999999];
    for (const name of ["Needs", "Wants", "Savings"] as const) {
      for (const total of totals) {
        const parts = starterItemAmounts(name, total);
        expect(parts.reduce((s, v) => s + v, 0)).toBe(total);
        expect(parts.every((v) => Number.isInteger(v) && v >= 0)).toBe(true);
      }
    }
  });

  it("splitting every preset's category amounts leaves exactly 0 to assign", () => {
    for (const p of SPLIT_PRESETS) {
      for (const total of [7, 45000, 45001, 87654, 1234567]) {
        const split = splitTotal(total, p);
        for (const name of ["Needs", "Wants", "Savings"] as const) {
          expect(starterItemAmounts(name, split[name]).reduce((s, v) => s + v, 0)).toBe(split[name]);
        }
      }
    }
  });

  it("weightedSplit rounds suggestions to a friendly step and stays exact", () => {
    expect(weightedSplit(10000, [1, 1, 2])).toEqual([2500, 2500, 5000]);
    expect(weightedSplit(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(weightedSplit(5, [0, 0])).toEqual([3, 2]);
    expect(weightedSplit(5, [])).toEqual([]);
    expect(weightedSplit(Number.NaN, [1, 2])).toEqual([0, 0]);
  });

  it("starter items have durable ids", () => {
    expect(starterItemId("Needs", "Rent / EMI")).toBe("starter:needs:rent-emi");
  });
});
