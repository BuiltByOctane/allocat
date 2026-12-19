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
    // @ts-expect-error - unknown id
    expect(reducer(initialState, { type: "SET_PRESET", id: "10-10-80" })).toBe(initialState);
  });

  it("back never leaves the welcome or returns past a saved plan", () => {
    expect(PREVIOUS.welcome).toBeNull();
    expect(PREVIOUS.plan).toBe("payday");
    expect(PREVIOUS.sms).toBeNull();
  });

  it("back walks the category steps in reverse to the plan", () => {
    expect([PREVIOUS.other, PREVIOUS.savings, PREVIOUS.wants, PREVIOUS.needs]).toEqual([
      "savings",
      "wants",
      "needs",
      "plan",
    ]);
  });

  it("OPEN_CATEGORIES builds the draft once and keeps edits on a return", () => {
    let s = reducer({ ...initialState, amount: 45000 }, { type: "OPEN_CATEGORIES" });
    expect(s.draft?.targets.Needs).toBe(22500);
    s = reducer(s, { type: "SET_ITEM_AMOUNT", category: "Needs", key: "starter:needs:rent-emi", amount: 9000 });
    const edited = s.draft;
    s = reducer(s, { type: "OPEN_CATEGORIES" });
    expect(s.draft).toBe(edited);
    // A different split re-seeds it.
    s = reducer(reducer(s, { type: "SET_PRESET", id: "60-20-20" }), { type: "OPEN_CATEGORIES" });
    expect(s.draft?.targets.Needs).toBe(27000);
  });

  it("item actions add (unique keys), rename, re-amount and remove", () => {
    let s = reducer({ ...initialState, amount: 45000 }, { type: "OPEN_CATEGORIES" });
    s = reducer(s, { type: "ADD_ITEM", category: "Other", name: "Pets" });
    s = reducer(s, { type: "ADD_ITEM", category: "Other" });
    const [pets, blank] = s.draft!.items.Other;
    expect(pets.name).toBe("Pets");
    expect(pets.key).not.toBe(blank.key);
    s = reducer(s, { type: "SET_ITEM_NAME", category: "Other", key: blank.key, name: "Medical" });
    s = reducer(s, { type: "SET_ITEM_AMOUNT", category: "Other", key: blank.key, amount: 800 });
    s = reducer(s, { type: "REMOVE_ITEM", category: "Other", key: pets.key });
    expect(s.draft!.items.Other).toMatchObject([{ name: "Medical", amount: 800 }]);
  });

  it("item actions are ignored before the draft exists", () => {
    expect(reducer(initialState, { type: "ADD_ITEM", category: "Needs" })).toBe(initialState);
  });

  it("custom split: switching to it keeps the typed amounts and builds the draft from them", () => {
    let st = reducer({ ...initialState, amount: 45000 }, { type: "SET_PRESET", id: "custom" });
    expect(st.custom).toEqual({ Needs: 0, Wants: 0, Savings: 0 });
    st = reducer(st, { type: "SET_CUSTOM", category: "Needs", amount: 30000.4 });
    st = reducer(st, { type: "SET_CUSTOM", category: "Wants", amount: -5 });
    expect(st.custom).toEqual({ Needs: 30000, Wants: 0, Savings: 0 });
    st = reducer(st, { type: "OPEN_CATEGORIES" });
    expect(st.draft?.targets).toEqual({ Needs: 30000, Wants: 0, Savings: 0 });
    // Back to a preset drops the custom mode.
    const back = reducer(st, { type: "SET_PRESET", id: "60-20-20" });
    expect(back.custom).toBeNull();
    expect(back.preset.id).toBe("60-20-20");
  });
});
