import { describe, expect, it } from "vitest";
import { AI_TRIAL_LIMITS, trialDecision } from "./access";

describe("AI_TRIAL_LIMITS", () => {
  it("gives 5 chat messages and one voice and bill try", () => {
    expect(AI_TRIAL_LIMITS).toEqual({ chat: 5, voice: 1, bill: 1 });
  });
});

describe("trialDecision", () => {
  it("allows and counts the first use", () => {
    expect(trialDecision(null, 5, null)).toEqual({ allowed: true, next: { used: 1, ref: null } });
  });

  it("refuses once the limit is reached", () => {
    expect(trialDecision({ used: 5, ref: null }, 5, null).allowed).toBe(false);
  });

  it("lets the same recording or document through without counting", () => {
    expect(trialDecision({ used: 1, ref: "s1" }, 1, "s1")).toEqual({ allowed: true, next: { used: 1, ref: "s1" } });
  });

  it("counts a new ref and stores it", () => {
    expect(trialDecision({ used: 0, ref: "old" }, 1, "new")).toEqual({ allowed: true, next: { used: 1, ref: "new" } });
  });

  it("never matches a null ref", () => {
    expect(trialDecision({ used: 1, ref: null }, 1, null).allowed).toBe(false);
  });
});
