import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESET,
  SPLIT_PRESETS,
  STARTER_ITEMS,
  buildStarterPlan,
  presetLabel,
  splitTotal,
  toServerCategories,
} from "./starterPlan";

const sum = (o: Record<string, number>) => Object.values(o).reduce((s, v) => s + v, 0);

function ids() {
  let n = 0;
  return () => `id-${++n}`;
}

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

describe("buildStarterPlan", () => {
  it("makes the four fixed categories with starter items", () => {
    const plan = buildStarterPlan(45000, DEFAULT_PRESET, ids());
    expect(plan.map((c) => c.name)).toEqual(["Needs", "Wants", "Savings", "Other"]);
    expect(plan.map((c) => c.items.map((i) => i.name))).toEqual([
      [...STARTER_ITEMS.Needs],
      [...STARTER_ITEMS.Wants],
      [...STARTER_ITEMS.Savings],
      [],
    ]);
    expect(plan.map((c) => c.allocationPct)).toEqual([50, 30, 20, 0]);
  });

  it("item amounts add up to their category, and categories to the total", () => {
    for (const p of SPLIT_PRESETS) {
      const plan = buildStarterPlan(45001, p, ids());
      expect(plan.reduce((s, c) => s + c.allocation, 0)).toBe(45001);
      for (const c of plan) {
        if (c.items.length) expect(c.items.reduce((s, i) => s + i.allocation, 0)).toBe(c.allocation);
      }
    }
  });

  it("stamps durable, unique item identities", () => {
    const plan = buildStarterPlan(1000, DEFAULT_PRESET, ids());
    const keys = plan.flatMap((c) => c.items.map((i) => i.templateItemId));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("starter:needs:rent-emi");
  });

  it("a zero total still names the items, at 0", () => {
    const plan = buildStarterPlan(0, DEFAULT_PRESET, ids());
    expect(plan.every((c) => c.allocation === 0 && c.items.every((i) => i.allocation === 0))).toBe(true);
  });
});

describe("toServerCategories", () => {
  it("maps the plan to the setupBudgetPlan payload", () => {
    const [needs] = toServerCategories(buildStarterPlan(1000, DEFAULT_PRESET, ids()));
    expect(needs).toMatchObject({ name: "Needs", type: "misc", allocated_amount: 500 });
    expect(needs.items[0]).toMatchObject({ name: "Rent / EMI", planned: 100, templateItemId: "starter:needs:rent-emi" });
  });
});
