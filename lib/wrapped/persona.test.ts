import { describe, expect, it } from "vitest";
import { personaCopy, pickPersona } from "@/lib/wrapped/persona";
import type { WrappedStats } from "@/lib/wrapped/types";

const NOW = new Date("2026-12-20T10:00:00Z");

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
    joinedAt: "2026-02-01T00:00:00Z",
    currency: "INR",
    ...over,
  };
}

describe("pickPersona", () => {
  it("steady planner with proof line", () => {
    const p = pickPersona(stats({ cyclesTotal: 12, cyclesOnPlan: 10 }), NOW);
    expect(p.id).toBe("steady_planner");
    expect([p.line1, p.line2]).toEqual(["the steady", "planner."]);
    expect(p.proof).toBe("on plan 10 of 12 months");
  });

  it("highest score wins", () => {
    // debt 50/25 = 2 beats cycles 8/8 = 1
    const p = pickPersona(stats({ cyclesTotal: 10, cyclesOnPlan: 8, debtClearedPct: 50 }), NOW);
    expect(p.id).toBe("debt_slayer");
    expect(p.proof).toBe("cleared 50% of your debt");
  });

  it("ties go to table order", () => {
    const p = pickPersona(stats({ cyclesTotal: 8, cyclesOnPlan: 8, smsLogged: 100 }), NOW);
    expect(p.id).toBe("steady_planner");
  });

  it("autopilot proof", () => {
    expect(pickPersona(stats({ smsLogged: 212 }), NOW).proof).toBe("212 spends logged for you");
  });

  it("goal getter singular and plural", () => {
    expect(pickPersona(stats({ goalsReached: 1 }), NOW).proof).toBe("1 goal reached");
    expect(pickPersona(stats({ goalsReached: 3 }), NOW).proof).toBe("3 goals reached");
  });

  it("climber proof", () => {
    const p = pickPersona(stats({ netWorthChangePct: 21 }), NOW);
    expect(p.id).toBe("climber");
    expect(p.proof).toBe("net worth up 21%");
  });

  it("new user with no data gets fresh start", () => {
    const p = pickPersona(stats({ joinedAt: "2026-12-10T00:00:00Z" }), NOW);
    expect(p.id).toBe("fresh_start");
    expect(p.proof).toBe("first 2 weeks with AlloCat");
  });

  it("new user in first week reads singular", () => {
    expect(pickPersona(stats({ joinedAt: "2026-12-18T00:00:00Z" }), NOW).proof).toBe("first 1 week with AlloCat");
  });

  it("data persona beats fresh start for a new user", () => {
    expect(pickPersona(stats({ joinedAt: "2026-12-10T00:00:00Z", smsLogged: 150 }), NOW).id).toBe("autopilot");
  });

  it("long-tenure user with little data is a work in progress", () => {
    const p = pickPersona(stats({ joinedAt: "2026-03-01T00:00:00Z", spendsTracked: 40 }), NOW);
    expect(p.id).toBe("work_in_progress");
    expect([p.line1, p.line2]).toEqual(["the work", "in progress."]);
    expect(p.proof).toBe("40 spends tracked this year");
  });

  it("below-threshold metrics do not qualify", () => {
    expect(pickPersona(stats({ cyclesOnPlan: 7, cyclesTotal: 7, debtClearedPct: 24, smsLogged: 99, netWorthChangePct: 9 }), NOW).id)
      .toBe("work_in_progress");
  });

  it("every second line fits the letter (≤ 12 chars)", () => {
    const all = [
      stats({ cyclesTotal: 9, cyclesOnPlan: 9 }),
      stats({ debtClearedPct: 30 }),
      stats({ smsLogged: 120 }),
      stats({ goalsReached: 1 }),
      stats({ netWorthChangePct: 15 }),
      stats({ joinedAt: "2026-12-01T00:00:00Z" }),
      stats(),
    ].map((s) => pickPersona(s, NOW));
    expect(new Set(all.map((p) => p.id)).size).toBe(7);
    for (const p of all) expect(p.line2.length).toBeLessThanOrEqual(12);
  });
});

describe("personaCopy", () => {
  it("renders a stored data persona", () => {
    expect(personaCopy("climber", stats({ netWorthChangePct: 21 }), NOW)).toEqual({
      id: "climber", line1: "the", line2: "climber.", proof: "net worth up 21%",
    });
  });
  it("keeps a stored fresh start even after the user ages past 60 days", () => {
    const p = personaCopy("fresh_start", stats({ joinedAt: "2026-12-01T00:00:00Z" }), new Date("2027-03-01T00:00:00Z"));
    expect(p.id).toBe("fresh_start");
    expect(p.line2).toBe("fresh start.");
  });
  it("work in progress with no spends has no zero in the proof", () => {
    const p = personaCopy("work_in_progress", stats({ spendsTracked: 0 }), NOW);
    expect(p.proof).not.toMatch(/\b0\b/);
    expect(p.proof).toBe("your plan is set for 2027");
  });
  it("renders work in progress", () => {
    expect(personaCopy("work_in_progress", stats({ spendsTracked: 1 }), NOW).proof).toBe("1 spend tracked this year");
  });
  it("matches pickPersona for the picked id", () => {
    const s = stats({ smsLogged: 150 });
    expect(personaCopy("autopilot", s, NOW)).toEqual(pickPersona(s, NOW));
  });
});

