import { describe, expect, it } from "vitest";
import { billCost, creditDay, creditPeriod, creditState, offerPacks } from "./plans";

const d = (s: string) => new Date(s);

describe("creditPeriod", () => {
  it("counts months from the day Premium started", () => {
    const p = creditPeriod(d("2026-12-22T10:00:00Z"), d("2027-02-05T00:00:00Z"));
    expect(p.start.toISOString()).toBe("2027-01-22T10:00:00.000Z");
    expect(p.end.toISOString()).toBe("2027-02-22T10:00:00.000Z");
  });

  it("a start on the 31st lands on the last day of short months", () => {
    const p = creditPeriod(d("2027-01-31T00:00:00Z"), d("2027-02-28T12:00:00Z"));
    expect(p.start.toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(p.end.toISOString()).toBe("2027-03-31T00:00:00.000Z");
  });

  it("the first month starts on the start day itself", () => {
    const p = creditPeriod(d("2026-12-22T10:00:00Z"), d("2026-12-22T10:00:00Z"));
    expect(p.start.toISOString()).toBe("2026-12-22T10:00:00.000Z");
  });
});

describe("creditDay", () => {
  it("turns over at midnight in India", () => {
    expect(creditDay(d("2026-12-22T18:29:00Z"))).toBe("2026-12-22");
    expect(creditDay(d("2026-12-22T18:31:00Z"))).toBe("2026-12-23");
  });
});

describe("creditState", () => {
  const anchor = d("2026-12-01T00:00:00Z");
  const now = d("2026-12-22T06:00:00Z");

  it("a fresh account has the full month and day", () => {
    expect(creditState(null, anchor, now)).toEqual({
      monthlyLeft: 150,
      dailyLeft: 30,
      pack: 0,
      resetsAt: "2027-01-01T00:00:00.000Z",
    });
  });

  it("counters from an earlier month or day count as zero", () => {
    const row = { period_start: "2026-11-01T00:00:00.000Z", period_used: 140, day: "2026-12-21", day_used: 30, pack_balance: 5 };
    expect(creditState(row, anchor, now)).toMatchObject({ monthlyLeft: 150, dailyLeft: 30, pack: 5 });
  });

  it("today's credits never exceed what the month has left", () => {
    const row = { period_start: "2026-12-01T00:00:00.000Z", period_used: 140, day: "2026-12-22", day_used: 4, pack_balance: 0 };
    expect(creditState(row, anchor, now)).toMatchObject({ monthlyLeft: 10, dailyLeft: 10 });
  });
});

describe("billCost", () => {
  it("a photo or short bill is 2, a long statement text 15", () => {
    expect(billCost(null)).toBe(2);
    expect(billCost("Big Bazaar 120")).toBe(2);
    expect(billCost("x".repeat(4001))).toBe(15);
  });
});

describe("offerPacks", () => {
  const base = { monthlyLeft: 100, dailyLeft: 30, pack: 0, resetsAt: "" };
  it("only when credits run low or today's are used", () => {
    expect(offerPacks(base)).toBe(false);
    expect(offerPacks({ ...base, monthlyLeft: 30 })).toBe(true);
    expect(offerPacks({ ...base, dailyLeft: 2 })).toBe(true);
  });
});
