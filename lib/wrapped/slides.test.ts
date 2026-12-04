import { describe, expect, it } from "vitest";
import { buildSlides, cardBlocks } from "@/lib/wrapped/slides";
import type { WrappedStats } from "@/lib/wrapped/types";

function stats(over: Partial<WrappedStats> = {}): WrappedStats {
  return {
    cyclesTotal: 0,
    cyclesOnPlan: 0,
    bestRun: null,
    plannedTotal: 0,
    categoryCount: 0,
    topCategories: [],
    smsLogged: 0,
    spendsTracked: 0,
    debtClearedPct: null,
    goalsReached: 0,
    netWorthChangePct: null,
    joinedAt: "2026-12-10T00:00:00Z",
    currency: "INR",
    ...over,
  };
}

const full = stats({
  cyclesTotal: 12,
  cyclesOnPlan: 10,
  plannedTotal: 250000,
  categoryCount: 9,
  topCategories: [{ name: "Rent", planned: 1 }, { name: "Food", planned: 1 }],
  smsLogged: 206,
  spendsTracked: 300,
  debtClearedPct: 38,
  goalsReached: 2,
  netWorthChangePct: 21,
});

describe("buildSlides", () => {
  it("fresh user sees intro then reveal only", () => {
    expect(buildSlides(stats())).toEqual(["intro", "reveal"]);
  });
  it("full data shows every slide in order", () => {
    expect(buildSlides(full)).toEqual([
      "intro", "planned", "top_categories", "on_plan", "auto_logged", "debt", "goals", "net_worth", "reveal",
    ]);
  });
  it("skips the top-categories slide with fewer than two categories", () => {
    expect(buildSlides({ ...full, topCategories: [{ name: "Food", planned: 1 }] })).not.toContain("top_categories");
  });
  it("skips months-on-plan when no cycle was on plan", () => {
    expect(buildSlides({ ...full, cyclesOnPlan: 0 })).not.toContain("on_plan");
  });
  it("skips a flat (0%) net worth", () => {
    expect(buildSlides({ ...full, netWorthChangePct: 0 })).not.toContain("net_worth");
  });
  it("skips debt at 0% and a falling net worth stays in-app", () => {
    const s = buildSlides({ ...full, debtClearedPct: 0, netWorthChangePct: -8 });
    expect(s).not.toContain("debt");
    expect(s).toContain("net_worth");
  });
});

describe("cardBlocks", () => {
  it("full data: three stats and time hero", () => {
    const c = cardBlocks(full);
    expect(c.stats).toEqual([
      { kind: "on_plan", value: "83%", label: "months on plan" },
      { kind: "debt", value: "38%", label: "debt cleared" },
      { kind: "net_worth", value: "+21%", label: "net worth" },
    ]);
    expect(c.hero).toEqual({ kind: "time", value: "≈6 hrs", label: "saved by AlloCat auto-logging your spends" });
  });
  it("no auto-logging falls back to spends tracked, without ≈", () => {
    const c = cardBlocks({ ...full, smsLogged: 0, spendsTracked: 312 });
    expect(c.hero).toEqual({ kind: "spends", value: "312 spends", label: "tracked with AlloCat this year" });
  });
  it("one spend reads singular", () => {
    expect(cardBlocks(stats({ spendsTracked: 1 })).hero?.value).toBe("1 spend");
  });
  it("nothing tracked hides the hero", () => {
    expect(cardBlocks(stats()).hero).toBeNull();
  });
  it("card never shows a net-worth loss or 0% debt", () => {
    const c = cardBlocks({ ...full, netWorthChangePct: -8, debtClearedPct: 0 });
    expect(c.stats.map((s) => s.kind)).toEqual(["on_plan"]);
  });
  it("no on-plan cycle: no 0% stamp", () => {
    expect(cardBlocks({ ...full, cyclesOnPlan: 0 }).stats.map((x) => x.kind)).toEqual(["debt", "net_worth"]);
  });
  it("no ended cycles: no on-plan stamp", () => {
    expect(cardBlocks({ ...full, cyclesTotal: 0, cyclesOnPlan: 0 }).stats.map((s) => s.kind)).toEqual(["debt", "net_worth"]);
  });
});
