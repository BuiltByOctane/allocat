import { describe, expect, it } from "vitest";
import { summarizePending, toModelMessages } from "./pending";
import type { AiChatRow } from "@/lib/db";

const q = (table: string, operation: string, payload: Record<string, unknown>) => ({ table, operation, payload, recordId: "temp_1" });

describe("summarizePending", () => {
  it("names an unsynced new item", () => {
    const text = summarizePending([q("budget_items", "INSERT", { name: "Rent", planned: 15000 })]);
    expect(text).toContain("Rent");
    expect(text).toContain("not synced yet");
  });

  it("describes an unsynced spend", () => {
    expect(summarizePending([q("sms_transactions", "INSERT", { amount: 240, label: "Coffee" })])).toMatch(/spend 240.*Coffee.*not synced yet/);
  });

  it("is empty with nothing queued", () => {
    expect(summarizePending([])).toBe("");
  });

  it("stays under 1,000 characters", () => {
    const many = Array.from({ length: 200 }, (_, i) => q("budget_items", "INSERT", { name: `Item ${i}`, planned: i }));
    const text = summarizePending(many);
    expect(text.length).toBeLessThanOrEqual(1000);
    expect(text).toMatch(/and \d+ more/);
  });
});

describe("toModelMessages", () => {
  const row = (i: number, over: Partial<AiChatRow> = {}): AiChatRow => ({
    id: `r${i}`,
    conversationId: "c",
    role: i % 2 ? "assistant" : "user",
    text: `m${i}`,
    card: null,
    cardState: null,
    createdAt: new Date(2026, 11, 21, 0, i).toISOString(),
    ...over,
  });

  it("keeps the last 20 messages", () => {
    const out = toModelMessages(Array.from({ length: 30 }, (_, i) => row(i)));
    expect(out).toHaveLength(20);
    expect(out[19].text).toBe("m29");
  });

  it("turns a card into a short line with what happened to it", () => {
    const out = toModelMessages([
      row(0),
      row(1, { text: "", card: { id: "c1", title: "Move ₹2,000 To Savings", changes: [] }, cardState: { status: "undone" } }),
    ]);
    expect(out[1]).toEqual({ role: "assistant", text: "[Card: Move ₹2,000 To Savings, undone]" });
  });

  it("says when the user edited a card before applying it", () => {
    const out = toModelMessages([
      row(0, {
        role: "assistant",
        text: "",
        card: { id: "c1", title: "Gym", changes: [], edited: true },
        cardState: { status: "applied", applied: [], skipped: [] },
      }),
    ]);
    expect(out[0].text).toMatch(/^\[Card: Gym, applied, edited by the user/);
  });
});
