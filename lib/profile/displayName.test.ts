import { describe, expect, it } from "vitest";
import { DISPLAY_NAME_MAX, validateDisplayName } from "./displayName";

describe("validateDisplayName", () => {
  it("trims the name", () => {
    expect(validateDisplayName("  Asha Rao ")).toEqual({ ok: true, value: "Asha Rao" });
  });

  it("rejects an empty or blank name", () => {
    expect(validateDisplayName("").ok).toBe(false);
    expect(validateDisplayName("   ").ok).toBe(false);
  });

  it("allows exactly the maximum length", () => {
    expect(validateDisplayName("a".repeat(DISPLAY_NAME_MAX)).ok).toBe(true);
  });

  it("rejects a name over the maximum length", () => {
    const res = validateDisplayName("a".repeat(DISPLAY_NAME_MAX + 1));
    expect(res.ok).toBe(false);
  });

  it("counts an emoji as one character", () => {
    const name = "a".repeat(DISPLAY_NAME_MAX - 1) + "\u{1F431}";
    expect(validateDisplayName(name).ok).toBe(true);
  });
});
