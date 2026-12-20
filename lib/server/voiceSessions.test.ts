import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { __resetVoiceSessionsForTests, openVoiceSession, takeParse } from "./voiceSessions";

describe("voice sessions", () => {
  beforeEach(() => {
    process.env.VOICE_SESSION_SECRET = "test-secret";
    __resetVoiceSessionsForTests();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows 12 parses per session, then refuses", () => {
    const id = openVoiceSession("u1");
    for (let i = 0; i < 12; i++) expect(takeParse(id, "u1")).toBe(true);
    expect(takeParse(id, "u1")).toBe(false);
  });

  it("accepts a session minted by another server instance", () => {
    const id = openVoiceSession("u1");
    __resetVoiceSessionsForTests(); // this instance has never seen it
    expect(takeParse(id, "u1")).toBe(true);
  });

  it("refuses another user's session", () => {
    const id = openVoiceSession("u1");
    expect(takeParse(id, "u2")).toBe(false);
  });

  it("refuses an unknown or forged session id", () => {
    expect(takeParse("nope", "u1")).toBe(false);
    const id = openVoiceSession("u1");
    const [exp, nonce] = id.split(".");
    expect(takeParse(`${exp}.${nonce}.forged`, "u1")).toBe(false);
    expect(takeParse(`${Number(exp) + 60_000}.${nonce}.${id.split(".")[2]}`, "u1")).toBe(false);
  });

  it("expires after 5 minutes", () => {
    vi.useFakeTimers();
    const id = openVoiceSession("u1");
    vi.advanceTimersByTime(5 * 60_000 + 1);
    expect(takeParse(id, "u1")).toBe(false);
  });
});
