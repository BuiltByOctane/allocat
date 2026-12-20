import { describe, expect, it } from "vitest";
import { voiceRowsReducer, type VoiceRow } from "./voiceRows";
import type { VoiceSpend } from "@/lib/ai/voice/spends";

const coffee: VoiceSpend = { key: "k-coffee", name: "Coffee", amount: 240, itemId: "i1", category: "Wants" };
const metro: VoiceSpend = { key: "k-metro", name: "Metro", amount: 90, itemId: null, category: "Needs" };
const coffee250: VoiceSpend = { key: "k-coffee250", name: "Coffee", amount: 250, itemId: "i1", category: "Wants" };

function idle(s: VoiceSpend): VoiceRow {
  return { ...s, state: "idle" };
}

describe("voiceRowsReducer", () => {
  it("replace swaps idle rows for the new list", () => {
    const out = voiceRowsReducer([{ ...idle(coffee), sessionId: "s1" }], { type: "replace", spends: [coffee250, metro], sessionId: "s1" });
    expect(out.map((r) => r.key)).toEqual(["k-coffee250#0", "k-metro#0"]);
  });

  it("replace keeps allocated and pending rows first", () => {
    const rows: VoiceRow[] = [
      { ...coffee, state: "allocated", txnId: "t1", itemName: "Eating out" },
      { ...metro, state: "pending" },
    ];
    const out = voiceRowsReducer(rows, { type: "replace", spends: [], sessionId: "s1" });
    expect(out.map((r) => [r.key, r.state])).toEqual([
      ["k-coffee", "allocated"],
      ["k-metro", "pending"],
    ]);
  });

  it("replace trusts the model's list: a returned spend is a new row even if one like it is allocated", () => {
    // The model is told what is allocated and returns only what is not, so a
    // spend that looks the same is a real second spend (metro there and back).
    const rows: VoiceRow[] = [{ ...coffee, state: "allocated", txnId: "t1", sessionId: "s1" }];
    const out = voiceRowsReducer(rows, { type: "replace", spends: [coffee, metro], sessionId: "s1" });
    expect(out.map((r) => r.state)).toEqual(["allocated", "idle", "idle"]);
    expect(new Set(out.map((r) => r.key)).size).toBe(3);
  });

  it("replace keeps a chosen category for a row that stays", () => {
    const rows: VoiceRow[] = [{ ...metro, key: "k-metro#0", base: "k-metro", sessionId: "s1", state: "idle", createCategoryId: "cat-needs" }];
    const out = voiceRowsReducer(rows, { type: "replace", spends: [metro], sessionId: "s1" });
    expect(out[0].createCategoryId).toBe("cat-needs");
  });

  it("pending on a row that is already pending or allocated does nothing (double tap)", () => {
    const pending: VoiceRow[] = [{ ...coffee, state: "pending" }];
    expect(voiceRowsReducer(pending, { type: "pending", key: "k-coffee" })).toBe(pending);
    const done: VoiceRow[] = [{ ...coffee, state: "allocated", txnId: "t1" }];
    expect(voiceRowsReducer(done, { type: "pending", key: "k-coffee" })).toBe(done);
  });

  it("allocated records the ledger id and item name", () => {
    const out = voiceRowsReducer([{ ...coffee, state: "pending" }], {
      type: "allocated",
      key: "k-coffee",
      txnId: "t9",
      itemName: "Eating out",
    });
    expect(out[0]).toMatchObject({ state: "allocated", txnId: "t9", itemName: "Eating out" });
  });

  it("failed and undone go back to idle without a ledger id", () => {
    const failed = voiceRowsReducer([{ ...coffee, state: "pending" }], { type: "failed", key: "k-coffee" });
    expect(failed[0].state).toBe("idle");
    const undone = voiceRowsReducer([{ ...coffee, state: "allocated", txnId: "t1" }], { type: "undone", key: "k-coffee" });
    expect(undone[0].state).toBe("idle");
    expect(undone[0].txnId).toBeUndefined();
  });

  it("category sets the category to create the new item in", () => {
    const out = voiceRowsReducer([idle(metro)], { type: "category", key: "k-metro", categoryId: "cat-wants" });
    expect(out[0].createCategoryId).toBe("cat-wants");
  });
});

describe("repeated spends and recordings", () => {
  const metroOut: VoiceSpend = { key: "k-m40", name: "Metro", amount: 40, itemId: "i9", category: "Needs" };

  it("two identical spends become two rows with their own keys", () => {
    const out = voiceRowsReducer([], { type: "replace", spends: [metroOut, metroOut], sessionId: "s1" });
    expect(out).toHaveLength(2);
    expect(new Set(out.map((r) => r.key)).size).toBe(2);
  });

  it("allocating one of two identical rows leaves the other idle", () => {
    const rows = voiceRowsReducer([], { type: "replace", spends: [metroOut, metroOut], sessionId: "s1" });
    const first = rows[0].key;
    const pending = voiceRowsReducer(rows, { type: "pending", key: first });
    const done = voiceRowsReducer(pending, { type: "allocated", key: first, txnId: "t1", itemName: "Travel" });
    expect(done.map((r) => r.state)).toEqual(["allocated", "idle"]);
  });

  it("the remaining identical spend can still be allocated after the next parse", () => {
    let rows = voiceRowsReducer([], { type: "replace", spends: [metroOut, metroOut], sessionId: "s1" });
    rows = voiceRowsReducer(rows, { type: "pending", key: rows[0].key });
    rows = voiceRowsReducer(rows, { type: "allocated", key: rows[0].key, txnId: "t1", itemName: "Travel" });
    // The model now returns only the one not allocated yet.
    rows = voiceRowsReducer(rows, { type: "replace", spends: [metroOut], sessionId: "s1" });
    expect(rows.map((r) => r.state)).toEqual(["allocated", "idle"]);
    expect(rows[0].key).not.toBe(rows[1].key);
  });

  it("a new recording keeps the idle rows of the previous one", () => {
    let rows = voiceRowsReducer([], { type: "replace", spends: [coffee, metro], sessionId: "s1" });
    rows = voiceRowsReducer(rows, { type: "replace", spends: [{ ...coffee250, key: "k-lunch", name: "Lunch", amount: 320 }], sessionId: "s2" });
    expect(rows.map((r) => r.name)).toEqual(["Coffee", "Metro", "Lunch"]);
  });
});
