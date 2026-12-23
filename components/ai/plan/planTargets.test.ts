import { describe, expect, it } from "vitest";
import { planTargets, sameTarget } from "./planTargets";

const periods = { current: { start: "2026-12-11", end: "2027-01-10" }, next: { start: "2027-01-11", end: "2027-02-10" } };
const planned = (month: number) => ({ month, year: 2026, total: 5, empty: false });

describe("planTargets", () => {
  it("offers only this cycle, fresh, when the current cycle has no plan", () => {
    expect(planTargets({ budgets: { b1: { month: 12, year: 2026, total: 0, empty: true } }, cycleOffsets: { 0: "b1" } }, periods)).toEqual([
      { offset: 0, fresh: true, ...periods.current },
    ]);
  });

  it("treats a missing budget row as no plan", () => {
    expect(planTargets({ budgets: {}, cycleOffsets: {} }, periods)).toEqual([{ offset: 0, fresh: true, ...periods.current }]);
  });

  it("offers adjust this cycle and a fresh next cycle", () => {
    expect(planTargets({ budgets: { b1: planned(12) }, cycleOffsets: { 0: "b1" } }, periods)).toEqual([
      { offset: 0, fresh: false, ...periods.current },
      { offset: 1, fresh: true, ...periods.next },
    ]);
  });

  it("adjusts next cycle when it already has a plan", () => {
    const snap = { budgets: { b1: planned(12), b2: planned(1) }, cycleOffsets: { 0: "b1", 1: "b2" } };
    expect(planTargets(snap, periods)[1]).toEqual({ offset: 1, fresh: false, ...periods.next });
  });
});

describe("sameTarget", () => {
  it("matches the same cycle and mode only", () => {
    const a = { offset: 0 as const, fresh: false, start: "2026-12-11", end: "2027-01-10" };
    expect(sameTarget(a, { ...a })).toBe(true);
    expect(sameTarget(a, { ...a, offset: 1 })).toBe(false);
    expect(sameTarget(null, a)).toBe(false);
  });
});
