import { describe, expect, it } from "vitest";
import { isInAppVisit } from "./inApp";

const base = { origin: "https://allocat.xyz", currentPath: "/legal/privacy-policy" };

describe("isInAppVisit", () => {
  it("is false for a direct open with no referrer", () => {
    expect(isInAppVisit({ ...base, initialUrl: "https://allocat.xyz/legal/privacy-policy", referrer: "" })).toBe(false);
  });

  it("is false when arriving from another site", () => {
    expect(isInAppVisit({ ...base, referrer: "https://grow.allocat.xyz/" })).toBe(false);
  });

  it("is true for a same-origin referrer", () => {
    expect(isInAppVisit({ ...base, referrer: "https://allocat.xyz/profile" })).toBe(true);
  });

  it("is true after a client-side navigation from another route", () => {
    expect(isInAppVisit({ ...base, initialUrl: "https://allocat.xyz/dashboard", referrer: "" })).toBe(true);
  });

  it("ignores the query string of the loaded document", () => {
    expect(isInAppVisit({ ...base, initialUrl: "https://allocat.xyz/legal/privacy-policy?x=1" })).toBe(false);
  });

  it("is true in the native shell or an installed PWA", () => {
    expect(isInAppVisit({ ...base, native: true })).toBe(true);
    expect(isInAppVisit({ ...base, standalone: true })).toBe(true);
  });

  it("tolerates malformed values", () => {
    expect(isInAppVisit({ ...base, initialUrl: "http://[bad", referrer: "not a url" })).toBe(false);
  });
});
