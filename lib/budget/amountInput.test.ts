import { describe, expect, it } from "vitest";
import { amountToInput, formatAmountInput, formatWholeAmountInput, parseAmountInput } from "./amountInput";

describe("formatAmountInput", () => {
  it("groups digits in the locale", () => {
    expect(formatAmountInput("75000", "en-US")).toBe("75,000");
    expect(formatAmountInput("1245800", "en-IN")).toBe("12,45,800");
    expect(formatAmountInput("75000", "de-DE")).toBe("75.000");
  });

  it("drops junk and leading zeros, keeps one decimal with two places", () => {
    expect(formatAmountInput("₹0075a00", "en-US")).toBe("7,500");
    expect(formatAmountInput("12.345.6", "en-US")).toBe("12.34");
    expect(formatAmountInput("12,5", "de-DE")).toBe("12,5");
    expect(formatAmountInput("", "en-US")).toBe("");
  });

  it("keeps huge numbers exact", () => {
    expect(formatAmountInput("12345678901234567890", "en-US")).toBe("12,345,678,901,234,567,890");
  });
});

describe("parseAmountInput", () => {
  it("reads grouped text back", () => {
    expect(parseAmountInput("12,45,800", "en-IN")).toBe(1245800);
    expect(parseAmountInput("75.000,5", "de-DE")).toBe(75000.5);
    expect(parseAmountInput("", "en-US")).toBe(0);
  });
});

describe("amountToInput", () => {
  it("is empty for zero and grouped otherwise", () => {
    expect(amountToInput(0, "en-US")).toBe("");
    expect(amountToInput(18000, "en-US")).toBe("18,000");
    expect(amountToInput(1234.5, "en-US")).toBe("1,234.5");
  });
});

describe("formatWholeAmountInput", () => {
  it("groups whole amounts in the locale", () => {
    expect(formatWholeAmountInput("1245800", "en-IN")).toBe("12,45,800");
    expect(formatWholeAmountInput("75000", "de-DE")).toBe("75.000");
  });

  it("ignores separators, so regrouped text keeps growing", () => {
    expect(formatWholeAmountInput("75.0001", "de-DE")).toBe("750.001");
    expect(formatWholeAmountInput("1,2345", "en-US")).toBe("12,345");
  });

  it("drops leading zeros and empties on no digits", () => {
    expect(formatWholeAmountInput("000", "en-US")).toBe("");
    expect(formatWholeAmountInput("₹", "en-US")).toBe("");
  });

  it("caps the digit count", () => {
    expect(formatWholeAmountInput("12345", "en-US", 3)).toBe("123");
  });
});
