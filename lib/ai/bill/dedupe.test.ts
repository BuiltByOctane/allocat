import { describe, expect, it } from "vitest";
import { groupIdOf, matchLedger, type LedgerRow } from "./dedupe";

function row(over: Partial<LedgerRow>): LedgerRow {
  return {
    id: "r",
    amount: 100,
    occurredAt: "2026-12-10T12:00:00",
    status: "categorized",
    dedupeKey: null,
    originalAmount: null,
    budgetItemId: "i1",
    ...over,
  };
}

const debit = (key: string, date: string, amount: number) => ({ key, date, amount });

describe("groupIdOf", () => {
  it("reads the write group from a manual key", () => {
    expect(groupIdOf("manual_g1_u1")).toBe("g1");
    expect(groupIdOf("manual_u1")).toBeNull();
    expect(groupIdOf("manual_split:s:1")).toBeNull();
    expect(groupIdOf(null)).toBeNull();
  });
});

describe("matchLedger", () => {
  it("matches the same amount within a day", () => {
    const m = matchLedger([debit("a", "2026-12-11", 100)], [row({ id: "r1" })]);
    expect(m.get("a")).toEqual({ kind: "logged", rowIds: ["r1"] });
  });

  it("does not match two days apart", () => {
    const m = matchLedger([debit("a", "2026-12-12", 100)], [row({ id: "r1" })]);
    expect(m.has("a")).toBe(false);
  });

  it("uses each ledger row once", () => {
    const m = matchLedger([debit("a", "2026-12-10", 100), debit("b", "2026-12-10", 100)], [row({ id: "r1" })]);
    expect(m.size).toBe(1);
  });

  it("prefers the closest date", () => {
    const m = matchLedger(
      [debit("a", "2026-12-10", 100)],
      [row({ id: "far", occurredAt: "2026-12-11T12:00:00" }), row({ id: "near" })],
    );
    expect(m.get("a")).toEqual({ kind: "logged", rowIds: ["near"] });
  });

  it("matches a bill split across items by its write group", () => {
    const m = matchLedger(
      [debit("a", "2026-12-10", 2300)],
      [row({ id: "r1", amount: 1820, dedupeKey: "manual_g1_x" }), row({ id: "r2", amount: 480, dedupeKey: "manual_g1_y" })],
    );
    expect(m.get("a")).toEqual({ kind: "logged", rowIds: ["r1", "r2"] });
  });

  it("matches split rows by their original amount", () => {
    const m = matchLedger(
      [debit("a", "2026-12-10", 2300)],
      [row({ id: "r1", amount: 1300, originalAmount: 2300 }), row({ id: "r2", amount: 1000, originalAmount: 2300 })],
    );
    expect(m.get("a")).toEqual({ kind: "logged", rowIds: ["r1", "r2"] });
  });

  it("reports pending and ignored rows, and never matches duplicates", () => {
    const m = matchLedger(
      [debit("a", "2026-12-10", 100), debit("b", "2026-12-10", 200), debit("c", "2026-12-10", 300)],
      [
        row({ id: "p", status: "pending", budgetItemId: null }),
        row({ id: "i", amount: 200, status: "ignored" }),
        row({ id: "d", amount: 300, status: "duplicate" }),
      ],
    );
    expect(m.get("a")).toEqual({ kind: "pending", rowId: "p" });
    expect(m.get("b")).toEqual({ kind: "ignored", rowId: "i" });
    expect(m.has("c")).toBe(false);
  });

  it("compares to the paisa", () => {
    const m = matchLedger([debit("a", "2026-12-10", 100.1)], [row({ amount: 100.12 })]);
    expect(m.has("a")).toBe(false);
  });

  it("sees a re-uploaded statement as already logged", () => {
    const debits = [debit("a", "2026-12-03", 45), debit("b", "2026-12-03", 45), debit("c", "2026-12-09", 320)];
    const previousImport = [
      row({ id: "x", amount: 45, occurredAt: "2026-12-03T12:00:00", dedupeKey: "manual_g1_1" }),
      row({ id: "y", amount: 45, occurredAt: "2026-12-03T12:00:00", dedupeKey: "manual_g1_2" }),
      row({ id: "z", amount: 320, occurredAt: "2026-12-09T12:00:00", dedupeKey: "manual_g2_1" }),
    ];
    const m = matchLedger(debits, previousImport);
    expect([...m.values()].every((v) => v.kind === "logged")).toBe(true);
    expect(m.size).toBe(3);
  });

  it("matches single rows for every debit before trying sums", () => {
    const m = matchLedger(
      [debit("big", "2026-12-03", 200), debit("a", "2026-12-03", 100), debit("b", "2026-12-04", 100)],
      [
        row({ id: "x", amount: 100, occurredAt: "2026-12-03T12:00:00", dedupeKey: "manual_g_1" }),
        row({ id: "y", amount: 100, occurredAt: "2026-12-04T12:00:00", dedupeKey: "manual_g_2" }),
      ],
    );
    expect(m.get("a")).toEqual({ kind: "logged", rowIds: ["x"] });
    expect(m.get("b")).toEqual({ kind: "logged", rowIds: ["y"] });
    expect(m.has("big")).toBe(false);
  });
});
