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
