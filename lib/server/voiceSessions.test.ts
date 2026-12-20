import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { openVoiceSession, takeParse } from "./voiceSessions";

describe("voice sessions", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows 12 parses per session, then refuses", () => {
    const id = openVoiceSession("u1");
    for (let i = 0; i < 12; i++) expect(takeParse(id, "u1")).toBe(true);
    expect(takeParse(id, "u1")).toBe(false);
  });

  it("refuses another user's session", () => {
    const id = openVoiceSession("u1");
    expect(takeParse(id, "u2")).toBe(false);
  });

  it("refuses an unknown session", () => {
    expect(takeParse("nope", "u1")).toBe(false);
  });

  it("expires after 5 minutes", () => {
    vi.useFakeTimers();
    const id = openVoiceSession("u1");
    vi.advanceTimersByTime(5 * 60_000 + 1);
    expect(takeParse(id, "u1")).toBe(false);
  });
});
