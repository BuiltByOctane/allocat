import { describe, expect, it } from "vitest";
import { FIXED_CATEGORIES, fixedCategory, fixedOrder, isFixedSet } from "./fixedCategories";

describe("fixedCategories", () => {
  it("lists Needs, Wants, Savings, Other in order", () => {
    expect(FIXED_CATEGORIES.map((c) => c.name)).toEqual(["Needs", "Wants", "Savings", "Other"]);
  });

  it("matches names trimmed and case-insensitively", () => {
    expect(fixedCategory(" needs ")?.name).toBe("Needs");
    expect(fixedCategory("SAVINGS")?.tone).toBe("green");
    expect(fixedCategory("Groceries")).toBeNull();
    expect(fixedCategory(null)).toBeNull();
  });

  it("orders fixed names first, legacy after", () => {
    const names = ["Food", "Other", "Needs", "Savings"];
    expect([...names].sort((a, b) => fixedOrder(a) - fixedOrder(b))).toEqual(["Needs", "Savings", "Other", "Food"]);
  });

  it("is a fixed set only when every name is fixed", () => {
    expect(isFixedSet(["Needs", "Wants", "Savings", "Other"])).toBe(true);
    expect(isFixedSet(["Needs", "Wants", "Savings"])).toBe(true);
    expect(isFixedSet(["Needs", "Housing"])).toBe(false);
    expect(isFixedSet([])).toBe(false);
  });
});
