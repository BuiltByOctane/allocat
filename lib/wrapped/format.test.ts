import { describe, expect, it } from "vitest";
import { formatPct, formatTimeSaved, parseStats } from "@/lib/wrapped/format";

describe("formatTimeSaved", () => {
  it("returns null when nothing was auto-logged", () => {
    expect(formatTimeSaved(0)).toBeNull();
  });
  it("shows minutes under an hour", () => {
    expect(formatTimeSaved(20)).toBe("≈35 min");
  });
  it("shows singular hour", () => {
    expect(formatTimeSaved(34)).toBe("≈1 hr");
  });
  it("keeps one decimal under 10 hours when not whole", () => {
    expect(formatTimeSaved(52)).toBe("≈1.5 hrs");
  });
  it("rounds to whole hours", () => {
    expect(formatTimeSaved(206)).toBe("≈6 hrs");
  });
});

describe("formatPct", () => {
  it("formats plain", () => expect(formatPct(38)).toBe("38%"));
  it("formats signed positive", () => expect(formatPct(21, true)).toBe("+21%"));
  it("formats signed negative with a true minus", () => expect(formatPct(-8, true)).toBe("−8%"));
});

const base = {
  cycles_total: 12,
  cycles_on_plan: 10,
  best_run_start: "2026-03-01",
  best_run_end: "2026-08-01",
  best_run_len: 6,
  planned_total: "250000.00",
  category_count: 9,
  top_categories: [{ name: "Rent", planned: 120000 }],
  sms_logged: 212,
  spends_tracked: 300,
  debt_paid_2026: 380,
  debt_owed_base: 1000,
  goals_reached: 2,
  nw_base: 1000,
  nw_last: 1210,
  nw_span_days: 90,
  joined_at: "2026-01-10T00:00:00+00:00",
  currency: "INR",
};

describe("parseStats", () => {
  it("maps and coerces the jsonb shape", () => {
    const s = parseStats(base);
    expect(s.cyclesOnPlan).toBe(10);
    expect(s.plannedTotal).toBe(250000);
    expect(s.bestRun).toEqual({ start: "2026-03-01", end: "2026-08-01", len: 6 });
    expect(s.debtClearedPct).toBe(38);
    expect(s.netWorthChangePct).toBe(21);
    expect(s.topCategories).toEqual([{ name: "Rent", planned: 120000 }]);
  });
  it("clamps debt cleared to 100", () => {
    expect(parseStats({ ...base, debt_paid_2026: 500, debt_owed_base: 400 }).debtClearedPct).toBe(100);
  });
  it("nulls debt cleared when nothing was owed", () => {
    expect(parseStats({ ...base, debt_owed_base: 0 }).debtClearedPct).toBeNull();
  });
  it("nulls net worth change for a short span", () => {
    expect(parseStats({ ...base, nw_span_days: 30 }).netWorthChangePct).toBeNull();
  });
  it("nulls net worth change for a non-positive baseline", () => {
    expect(parseStats({ ...base, nw_base: 0 }).netWorthChangePct).toBeNull();
  });
  it("nulls best run when there is none", () => {
    expect(parseStats({ ...base, best_run_len: 0, best_run_start: null }).bestRun).toBeNull();
  });
  it("survives null input", () => {
    const s = parseStats(null);
    expect(s.cyclesTotal).toBe(0);
    expect(s.smsLogged).toBe(0);
    expect(s.debtClearedPct).toBeNull();
    expect(s.netWorthChangePct).toBeNull();
    expect(s.topCategories).toEqual([]);
    expect(s.currency).toBe("INR");
  });
});
