import { describe, expect, it } from "vitest";
import { assignKeys, initialTyped, leftToAssign, resolveTotal, suggestionsFor, typedFromInput } from "@/lib/budget/editPlan";

describe("resolveTotal", () => {
  it("follows the items when nothing was typed", () => {
    expect(resolveTotal(null, 25000)).toEqual({ total: 25000, raisedBy: 0, unplanned: 0 });
    expect(resolveTotal(null, 18000).total).toBe(18000);
  });

  it("keeps a typed total that has room", () => {
    expect(resolveTotal(30000, 25000)).toEqual({ total: 30000, raisedBy: 0, unplanned: 5000 });
  });

  it("grows a typed total and reports by how much, then falls back", () => {
    expect(resolveTotal(30000, 32500)).toEqual({ total: 32500, raisedBy: 2500, unplanned: 0 });
    expect(resolveTotal(30000, 28000).total).toBe(30000);
  });

  it("ignores float noise", () => {
    expect(resolveTotal(0.3, 0.1 + 0.2)).toEqual({ total: 0.3, raisedBy: 0, unplanned: 0 });
    expect(resolveTotal(null, 0.1 + 0.2).total).toBe(0.3);
  });
});

describe("typed totals", () => {
  it("treats 0 or cleared as not typed", () => {
    expect(typedFromInput(0)).toBeNull();
    expect(typedFromInput(500)).toBe(500);
  });

  it("reads a saved total as typed only when it is above the items", () => {
    expect(initialTyped(30000, 25000)).toBe(30000);
    expect(initialTyped(25000, 25000)).toBeNull();
    expect(initialTyped(0, 25000)).toBeNull();
    expect(initialTyped(0.3, 0.1 + 0.2)).toBeNull();
  });
});

describe("assignKeys", () => {
  const keys = (rows: Map<string, { key: string }>) => [...rows].map(([id, r]) => [id, r.key]);

  it("keeps a row's key when its temporary id becomes real", () => {
    const first = assignKeys(new Map(), [{ id: "temp_1", name: "Rent" }]);
    const synced = assignKeys(first, [{ id: "a", name: "Rent" }]);
    expect(synced.get("a")?.key).toBe(first.get("temp_1")?.key);
    // and on every later pass
    expect(assignKeys(synced, [{ id: "a", name: "Rent" }]).get("a")?.key).toBe(first.get("temp_1")?.key);
  });

  it("leaves the other row alone when one of two with the same name is deleted", () => {
    const first = assignKeys(new Map(), [{ id: "a", name: "Rent" }, { id: "b", name: "Rent" }]);
    const after = assignKeys(first, [{ id: "b", name: "Rent" }]);
    expect(keys(after)).toEqual([["b", first.get("b")!.key]]);
    expect(first.get("a")!.key).not.toBe(first.get("b")!.key);
  });

  it("gives two synced rows with the same name one key each", () => {
    const first = assignKeys(new Map(), [{ id: "temp_1", name: "Rent" }, { id: "temp_2", name: "Rent" }]);
    const after = assignKeys(first, [{ id: "a", name: "Rent" }, { id: "b", name: "Rent" }]);
    expect(after.get("a")!.key).toBe(first.get("temp_1")!.key);
    expect(after.get("b")!.key).toBe(first.get("temp_2")!.key);
  });

  it("does not hand a deleted row's key to a new row of the same name", () => {
    const first = assignKeys(new Map(), [{ id: "a", name: "Rent" }]);
    const after = assignKeys(first, [{ id: "temp_9", name: "Rent" }]);
    expect(after.get("temp_9")!.key).not.toBe(first.get("a")!.key);
  });
});

describe("suggestionsFor", () => {
  it("offers the starter items not used yet", () => {
    expect(suggestionsFor("Needs", ["groceries "])).toEqual(["Rent / EMI", "Utilities", "Transport", "Insurance"]);
  });

  it("has ideas for Other and none for a category it does not know", () => {
    expect(suggestionsFor("Other", [])).toContain("Gifts");
    expect(suggestionsFor("Food", [])).toEqual([]);
  });
});

describe("leftToAssign", () => {
  it("is exactly 0 when decimal totals use up the budget", () => {
    expect(leftToAssign(100.3, [50.1, 50.2])).toBe(0);
    expect(leftToAssign(1000.3, [400.1, 600.2])).toBe(0);
  });

  it("goes negative when the totals are over the budget", () => {
    expect(leftToAssign(100, [60, 50.5])).toBe(-10.5);
  });
});
