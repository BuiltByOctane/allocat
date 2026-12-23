import { describe, expect, it } from "vitest";
import { CURRENCIES } from "@/lib/currency/catalog";
import { currencyUnitWord } from "./copy";

describe("currencyUnitWord", () => {
  it.each([
    ["Indian Rupee", "rupee"],
    ["US Dollar", "dollar"],
    ["Euro", "euro"],
    ["Pound Sterling", "pound"],
    ["Swiss Franc", "franc"],
    ["", "unit"],
  ])("%s → %s", (label, word) => {
    expect(currencyUnitWord(label)).toBe(word);
  });

  it("gives a single lowercase word for every catalog currency", () => {
    for (const c of CURRENCIES) expect(currencyUnitWord(c.label)).toMatch(/^[a-z]+$/);
  });
});
