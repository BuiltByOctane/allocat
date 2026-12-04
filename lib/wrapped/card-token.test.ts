import { describe, expect, it, vi } from "vitest";
import { coinFor, resolveCardToken } from "@/lib/wrapped/card-token";

const GOOD = "A".repeat(43);
const NOW = new Date("2026-12-20T00:00:00Z");

describe("resolveCardToken", () => {
  it("rejects a malformed token without a lookup", async () => {
    const lookup = vi.fn();
    expect(await resolveCardToken("../etc", NOW, lookup)).toBeNull();
    expect(await resolveCardToken("A".repeat(42), NOW, lookup)).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });
  it("returns null after the link expires", async () => {
    const lookup = vi.fn().mockResolvedValue({ persona: "x" });
    expect(await resolveCardToken(GOOD, new Date("2027-02-01T00:00:01Z"), lookup)).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });
  it("returns null for an unknown token", async () => {
    expect(await resolveCardToken(GOOD, NOW, async () => null)).toBeNull();
  });
  it("returns the row for a live token", async () => {
    const row = { persona: "autopilot" };
    expect(await resolveCardToken(GOOD, NOW, async (t) => (t === GOOD ? row : null))).toBe(row);
  });
});

describe("coinFor", () => {
  it.each([
    ["INR", "rupee"], ["USD", "dollar"], ["AUD", "dollar"], ["CAD", "dollar"], ["SGD", "dollar"],
    ["HKD", "dollar"], ["NZD", "dollar"], ["EUR", "euro"], ["GBP", "pound"], ["CNY", "yuan"],
    ["JPY", "yuan"], ["CHF", "3d-coin"], ["XYZ", "3d-coin"],
  ])("%s → %s", (code, name) => {
    expect(coinFor(code)).toBe(`/wrapped/3d/${name}.png`);
  });
});

describe("coinFor front-facing", () => {
  it("serves the front-facing coin set", () => {
    expect(coinFor("INR", "front")).toBe("/wrapped/3d/front/rupee.png");
    expect(coinFor("GBP", "front")).toBe("/wrapped/3d/front/pound.png");
    expect(coinFor("XYZ", "front")).toBe("/wrapped/3d/front/3d-coin.png");
  });
});

