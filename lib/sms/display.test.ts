import { describe, expect, it } from "vitest";
import { describeMerchant, initials, suggestedItemId } from "./display";
import type { MerchantRule } from "./match";

describe("describeMerchant", () => {
  it("title-cases all-caps bank text", () => {
    expect(describeMerchant("AMAZON PAY")).toEqual({ name: "Amazon Pay", upi: false });
  });
  it("strips a UPI prefix and flags the transfer", () => {
    expect(describeMerchant("UPI RAHUL K")).toEqual({ name: "Rahul K", upi: true });
    expect(describeMerchant("UPI/Swiggy")).toEqual({ name: "Swiggy", upi: true });
  });
  it("keeps mixed-case names and handles empties", () => {
    expect(describeMerchant("McDonald's")).toEqual({ name: "McDonald's", upi: false });
    expect(describeMerchant(null)).toEqual({ name: "Unknown merchant", upi: false });
    expect(describeMerchant("  ")).toEqual({ name: "Unknown merchant", upi: false });
  });
});

describe("initials", () => {
  it("takes the first letter of up to two words", () => {
    expect(initials("Amazon Pay")).toBe("AP");
    expect(initials("Paytm Cafe Corner")).toBe("PC");
    expect(initials("dmart")).toBe("D");
  });
  it("skips punctuation and falls back to ?", () => {
    expect(initials("(Zomato) Ltd")).toBe("ZL");
    expect(initials("--")).toBe("?");
  });
});

describe("suggestedItemId", () => {
  const rule: MerchantRule = { id: "r1", match_type: "exact", pattern: "swiggy", budget_item_id: "item-food", auto_apply: false };
  const pickable = new Set(["item-food"]);

  it("returns the rule's item when it is pickable now", () => {
    expect(suggestedItemId("swiggy", "SWIGGY", [rule], pickable)).toBe("item-food");
  });
  it("returns null without a rule, for another cycle's item, or for a UPI transfer", () => {
    expect(suggestedItemId("zomato", "ZOMATO", [rule], pickable)).toBeNull();
    expect(suggestedItemId("swiggy", "SWIGGY", [rule], new Set())).toBeNull();
    expect(suggestedItemId("swiggy", "UPI SWIGGY", [rule], pickable)).toBeNull();
    expect(suggestedItemId(null, "SWIGGY", [rule], pickable)).toBeNull();
  });
});
