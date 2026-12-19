import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESET,
  SPLIT_PRESETS,
  STARTER_ITEMS,
  presetLabel,
  splitTotal,
  starterItemId,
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

