import { describe, expect, it } from "vitest";
import { fitFontSize } from "./fitText";

describe("fitFontSize", () => {
  it("keeps the base size for short text", () => {
    expect(fitFontSize("₹17,702", 34, 18, 8)).toBe(34);
  });
  it("shrinks long figures in proportion", () => {
    expect(fitFontSize("₹1,00,00,000", 34, 18, 8)).toBe(22);
  });
  it("never goes below the minimum", () => {
    expect(fitFontSize("₹1,00,00,00,00,000", 34, 24, 8)).toBe(24);
  });
});
