import { describe, expect, it } from "vitest";
import { categoryIcon } from "./categoryIcon";
import subset from "./solar-subset.json";

describe("categoryIcon", () => {
  it("uses the fixed category glyph for Needs, Wants, Savings and Other", () => {
    expect(categoryIcon("🎉", "Needs")).toBe("solar:home-2-bold");
    expect(categoryIcon(null, "wants")).toBe("solar:bag-heart-bold");
    expect(categoryIcon("📦", "Savings")).toBe("solar:safe-2-bold");
    expect(categoryIcon("📦", "Other")).toBe("solar:widget-bold");
  });
  it("maps stored emoji", () => {
    expect(categoryIcon("🏠")).toBe("solar:home-2-bold");
    expect(categoryIcon("💰")).toBe("solar:safe-2-bold");
    expect(categoryIcon("🍽️")).toBe("solar:chef-hat-bold");
  });
  it("maps Material Symbols names", () => {
    expect(categoryIcon("shopping_cart")).toBe("solar:cart-large-2-bold");
  });
  it("falls back to the category name, then to a widget", () => {
    expect(categoryIcon(null, "Groceries")).toBe("solar:cart-large-2-bold");
    expect(categoryIcon("🦄", "Misc")).toBe("solar:widget-bold");
    expect(categoryIcon(undefined)).toBe("solar:widget-bold");
  });
  it("only returns icons that are in the bundled subset", () => {
    const inputs = ["🏠", "🍕", "🚗", "💊", "🎬", "📈", "🎯", "📦", "pets", "x"];
    for (const i of inputs) {
      expect(Object.keys(subset.icons)).toContain(categoryIcon(i).slice(6));
    }
  });
});
