import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/middleware", () => ({ updateSession: vi.fn() }));

/** The matcher is a single path-to-regexp group; as a plain RegExp it behaves the same for these paths. */
async function matches(path: string): Promise<boolean> {
  const { config } = await import("@/proxy");
  return new RegExp(`^${config.matcher[0]}$`).test(path);
}

describe("proxy matcher", () => {
  it("still runs auth on app pages", async () => {
    expect(await matches("/dashboard")).toBe(true);
    expect(await matches("/wrapped")).toBe(true);
  });
  it("skips audio files (Wrapped music, notification sounds)", async () => {
    expect(await matches("/wrapped/music/wrapped-2026.mp3")).toBe(false);
    expect(await matches("/sounds/chime.wav")).toBe(false);
    expect(await matches("/sounds/meow.mp3")).toBe(false);
  });
  it("skips images", async () => {
    expect(await matches("/wrapped/coins/rupee.png")).toBe(false);
  });
});
