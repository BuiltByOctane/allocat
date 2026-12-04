import { afterEach, describe, expect, it, vi } from "vitest";
import { clearWrappedCache, readWrappedCache, writeWrappedCache } from "@/lib/wrapped/cache";
import type { WrappedPayload } from "@/lib/wrapped/payload";

function stubStorage() {
  const m = new Map<string, string>();
  const ls = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  vi.stubGlobal("window", { localStorage: ls });
  return m;
}

afterEach(() => vi.unstubAllGlobals());

const payload = {
  persona: { id: "autopilot", line1: "the", line2: "autopilot.", proof: "212 spends logged for you" },
  slides: ["intro", "reveal"],
  shareUrl: "/api/wrapped/card/abc?v=1",
  canPreview: false,
} as unknown as WrappedPayload;

describe("wrapped cache", () => {
  it("round-trips a payload", () => {
    stubStorage();
    writeWrappedCache(payload);
    expect(readWrappedCache()).toEqual(payload);
  });
  it("returns null for corrupt JSON", () => {
    const m = stubStorage();
    m.set("allocat-wrapped-2026", "{nope");
    expect(readWrappedCache()).toBeNull();
  });
  it("clear forgets it", () => {
    stubStorage();
    writeWrappedCache(payload);
    clearWrappedCache();
    expect(readWrappedCache()).toBeNull();
  });
  it("is a no-op without window", () => {
    expect(readWrappedCache()).toBeNull();
    expect(() => writeWrappedCache(payload)).not.toThrow();
  });
});

describe("preferCached", () => {
  const cached = payload;
  it("keeps a fresh success", async () => {
    const { preferCached } = await import("@/lib/wrapped/cache");
    const fresh = { ok: true as const, data: { ...payload, shareUrl: "/new" } };
    expect(preferCached(fresh, cached)).toBe(fresh);
  });
  it("falls back to the cached story on a server error", async () => {
    const { preferCached } = await import("@/lib/wrapped/cache");
    expect(preferCached({ ok: false, reason: "error" }, cached)).toEqual({ ok: true, data: cached });
  });
  it("falls back to the cached story when a flag blip says closed", async () => {
    const { preferCached } = await import("@/lib/wrapped/cache");
    expect(preferCached({ ok: false, reason: "closed" }, cached)).toEqual({ ok: true, data: cached });
  });
  it("never shows a cached story to a signed-out user", async () => {
    const { preferCached } = await import("@/lib/wrapped/cache");
    expect(preferCached({ ok: false, reason: "unauthenticated" }, cached)).toEqual({ ok: false, reason: "unauthenticated" });
  });
  it("passes the failure through with no cache", async () => {
    const { preferCached } = await import("@/lib/wrapped/cache");
    expect(preferCached({ ok: false, reason: "error" }, null)).toEqual({ ok: false, reason: "error" });
  });
});
