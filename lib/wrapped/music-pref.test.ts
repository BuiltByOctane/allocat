import { afterEach, describe, expect, it, vi } from "vitest";
import { readMusicMuted, writeMusicMuted } from "@/lib/wrapped/music-pref";

afterEach(() => vi.unstubAllGlobals());

function stub() {
  const m = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) },
  });
}

describe("music mute preference", () => {
  it("defaults to sound on", () => {
    stub();
    expect(readMusicMuted()).toBe(false);
  });
  it("remembers muted", () => {
    stub();
    writeMusicMuted(true);
    expect(readMusicMuted()).toBe(true);
    writeMusicMuted(false);
    expect(readMusicMuted()).toBe(false);
  });
  it("is safe without window", () => {
    expect(readMusicMuted()).toBe(false);
    expect(() => writeMusicMuted(true)).not.toThrow();
  });
});
