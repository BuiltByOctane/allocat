import { describe, expect, it } from "vitest";
import { isInEntryWindow, isTokenLive, needsRecompute, WRAPPED_YEAR } from "@/lib/wrapped/window";

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe("isInEntryWindow", () => {
  it("is the 2026 year", () => expect(WRAPPED_YEAR).toBe(2026));
  it("closed on Dec 14", () => expect(isInEntryWindow(local(2026, 12, 14, 23))).toBe(false));
  it("open on Dec 15", () => expect(isInEntryWindow(local(2026, 12, 15, 0))).toBe(true));
  it("open on Jan 15", () => expect(isInEntryWindow(local(2027, 1, 15, 23))).toBe(true));
  it("closed on Jan 16", () => expect(isInEntryWindow(local(2027, 1, 16, 0))).toBe(false));
});

describe("isTokenLive", () => {
  it("live through Jan 31 2027", () => expect(isTokenLive(new Date("2027-01-31T23:59:00Z"))).toBe(true));
  it("dead from Feb 1 2027", () => expect(isTokenLive(new Date("2027-02-01T00:00:01Z"))).toBe(false));
});

describe("needsRecompute", () => {
  it("computes when there is no row", () => expect(needsRecompute(null, new Date("2026-12-20T09:00:00Z"))).toBe(true));
  it("recomputes a row from yesterday during December", () =>
    expect(needsRecompute("2026-12-19T22:00:00Z", new Date("2026-12-20T09:00:00Z"))).toBe(true));
  it("keeps a row from earlier today", () =>
    expect(needsRecompute("2026-12-20T01:00:00Z", new Date("2026-12-20T09:00:00Z"))).toBe(false));
  it("keeps refreshing into early January so December is counted", () =>
    expect(needsRecompute("2026-12-31T10:00:00Z", new Date("2027-01-02T09:00:00Z"))).toBe(true));
  it("freezes after the entry window closes", () =>
    expect(needsRecompute("2027-01-15T10:00:00Z", new Date("2027-01-20T09:00:00Z"))).toBe(false));
});
