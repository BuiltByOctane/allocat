import { describe, expect, it } from "vitest";
import { LAST_DAY } from "@/lib/budget/period";
import { PREVIOUS, initialState, reducer } from "./useOnboarding";

describe("onboarding state", () => {
  it("starts on welcome with no amount, no payday and 50/30/20", () => {
    expect(initialState.step).toBe("welcome");
    expect(initialState.amount).toBe(0);
    expect(initialState.payday).toBeNull();
    expect(initialState.preset.id).toBe("50-30-20");
  });

  it("GO moves between steps with a direction", () => {
    const s = reducer(initialState, { type: "GO", step: "payday", dir: -1 });
    expect(s.step).toBe("payday");
    expect(s.dir).toBe(-1);
    expect(reducer(s, { type: "GO", step: "plan" }).dir).toBe(1);
  });

  it("SET_AMOUNT keeps whole, non-negative amounts", () => {
    expect(reducer(initialState, { type: "SET_AMOUNT", amount: 45000.6 }).amount).toBe(45001);
    expect(reducer(initialState, { type: "SET_AMOUNT", amount: -5 }).amount).toBe(0);
    expect(reducer(initialState, { type: "SET_AMOUNT", amount: Number.NaN }).amount).toBe(0);
  });

  it.each([1, 25, 28, LAST_DAY])("SET_PAYDAY accepts %s", (day) => {
    expect(reducer(initialState, { type: "SET_PAYDAY", payday: day }).payday).toBe(day);
  });

  it.each([0, 29, 3.5, Number.NaN])("SET_PAYDAY ignores %s (never an explicit 1)", (n) => {
    expect(reducer(initialState, { type: "SET_PAYDAY", payday: n }).payday).toBeNull();
    expect(reducer({ ...initialState, payday: 15 }, { type: "SET_PAYDAY", payday: n }).payday).toBe(15);
  });

  it("SET_PRESET switches to a known preset only", () => {
    expect(reducer(initialState, { type: "SET_PRESET", id: "60-20-20" }).preset.needs).toBe(60);
    // @ts-expect-error — unknown id
    expect(reducer(initialState, { type: "SET_PRESET", id: "10-10-80" })).toBe(initialState);
  });

  it("back never leaves the welcome or returns past a saved plan", () => {
    expect(PREVIOUS.welcome).toBeNull();
    expect(PREVIOUS.plan).toBe("payday");
    expect(PREVIOUS.sms).toBeNull();
  });
});
