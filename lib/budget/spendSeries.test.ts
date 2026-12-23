import { describe, expect, it } from "vitest";
import { cycleTiming, spendSeries, sumInRange, smoothPath } from "./spendSeries";

const tx = (date: string, amount: number) => ({ date, amount });

describe("cycleTiming", () => {
  it("places today against the cycle", () => {
    expect(cycleTiming({ start: "2026-12-11", end: "2027-01-10" }, "2026-12-17")).toBe("current");
    expect(cycleTiming({ start: "2026-12-11", end: "2027-01-10" }, "2026-12-11")).toBe("current");
    expect(cycleTiming({ start: "2026-11-11", end: "2026-12-10" }, "2026-12-17")).toBe("past");
    expect(cycleTiming({ start: "2027-01-11", end: "2027-02-10" }, "2026-12-17")).toBe("future");
  });
});

describe("spendSeries", () => {
  const range = { start: "2026-12-01", end: "2026-12-31" };

  it("builds running totals up to today in a current cycle", () => {
    const s = spendSeries({ range, today: "2026-12-05", txns: [tx("2026-12-01", 100), tx("2026-12-03", 50)], spent: 150 });
    expect(s.days).toBe(31);
    expect(s.totals).toEqual([100, 100, 150, 150, 150]);
  });

  it("covers the whole cycle when it is past", () => {
    const s = spendSeries({ range, today: "2027-01-05", txns: [tx("2026-12-31", 10)], spent: 10 });
    expect(s.totals).toHaveLength(31);
    expect(s.totals[30]).toBe(10);
  });

  it("ignores transactions outside the cycle", () => {
    const s = spendSeries({ range, today: "2026-12-02", txns: [tx("2026-11-30", 999), tx("2026-12-02", 5)], spent: 5 });
    expect(s.totals).toEqual([0, 5]);
  });

  it("puts spending with no matching transaction on day 1, so the line ends at the real total", () => {
    const s = spendSeries({ range, today: "2026-12-03", txns: [tx("2026-12-02", 40)], spent: 100 });
    expect(s.totals).toEqual([60, 100, 100]);
  });

  it("returns no points for a future cycle", () => {
    const s = spendSeries({ range, today: "2026-11-20", txns: [], spent: 0 });
    expect(s.totals).toEqual([]);
  });
});

describe("sumInRange", () => {
  it("adds only transactions inside the range, inclusive", () => {
    expect(sumInRange([tx("2026-12-01", 1), tx("2026-12-31", 2), tx("2027-01-01", 4)], { start: "2026-12-01", end: "2026-12-31" })).toBe(3);
  });
});

describe("smoothPath", () => {
  it("draws a single move for one point and a curve through several", () => {
    expect(smoothPath([[0, 10]])).toBe("M 0.0 10.0");
    const d = smoothPath([[0, 10], [10, 5], [20, 5]]);
    expect(d.startsWith("M 0.0 10.0 C")).toBe(true);
    expect(d.endsWith("20.0 5.0")).toBe(true);
  });
});
