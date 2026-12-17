import { describe, expect, it } from "vitest";
import { splitEmojiLabel } from "./emojiLabel";
import { LIFE_CHIPS, TREAT_CHIPS } from "@/lib/budget/quizMapping";

describe("splitEmojiLabel", () => {
  it("splits a leading emoji from the text", () => {
    expect(splitEmojiLabel("🏠 Rent")).toEqual({ emoji: "🏠", text: "Rent" });
    expect(splitEmojiLabel("👨‍👩‍👧 Money for family")).toEqual({ emoji: "👨‍👩‍👧", text: "Money for family" });
  });

  it("returns labels without a leading emoji whole", () => {
    expect(splitEmojiLabel("Rent")).toEqual({ emoji: null, text: "Rent" });
    expect(splitEmojiLabel("Loan/EMI monthly")).toEqual({ emoji: null, text: "Loan/EMI monthly" });
  });

  it("finds an emoji on every quiz chip", () => {
    for (const chip of [...LIFE_CHIPS, ...TREAT_CHIPS]) {
      expect(splitEmojiLabel(chip.label).emoji).not.toBeNull();
    }
  });
});
