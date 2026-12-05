import { describe, expect, it } from "vitest";
import { textZoomFactor } from "@/lib/wrapped/text-zoom";

describe("textZoomFactor", () => {
  it("is 1 when DOM text renders at its declared size", () => {
    expect(textZoomFactor(600, 600)).toBe(1);
  });
  it("detects Android system font scaling (DOM text wider than the canvas reference)", () => {
    expect(textZoomFactor(780, 600)).toBe(1.3);
    expect(textZoomFactor(690, 600)).toBe(1.15);
  });
  it("ignores tiny measurement noise", () => {
    expect(textZoomFactor(603, 600)).toBe(1);
  });
  it("falls back to 1 on bad input and clamps extremes", () => {
    expect(textZoomFactor(0, 600)).toBe(1);
    expect(textZoomFactor(600, 0)).toBe(1);
    expect(textZoomFactor(NaN, 600)).toBe(1);
    expect(textZoomFactor(300, 600)).toBe(1); // never shrink-correct below 1
    expect(textZoomFactor(3000, 600)).toBe(2);
  });
});
