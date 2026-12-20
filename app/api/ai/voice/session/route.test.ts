import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
vi.mock("@/lib/supabase/server", () => ({ getAuthedUser: async () => user }));

const flags = { ai_enabled: true, voice_enabled: true };
vi.mock("@/lib/config/serverFlags", () => ({ getServerFlags: async () => flags }));

const openVoiceSession = vi.fn(() => "sess-1");
vi.mock("@/lib/server/voiceSessions", () => ({ openVoiceSession: (...a: unknown[]) => openVoiceSession(...(a as [])) }));

import { POST } from "./route";

const fetchMock = vi.fn();

describe("POST /api/ai/voice/session", () => {
  let n = 0;
  beforeEach(() => {
    // A fresh user per test keeps the burst limiter's buckets apart.
    n += 1;
    user = { id: `u${n}` };
    flags.ai_enabled = true;
    flags.voice_enabled = true;
    process.env.ELEVENLABS_API_KEY = "xi-test";
    fetchMock.mockReset();
    openVoiceSession.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("401 without a user", async () => {
    user = null;
    expect((await POST()).status).toBe(401);
  });

  it("403 when voice is switched off", async () => {
    flags.voice_enabled = false;
    expect((await POST()).status).toBe(403);
  });

  it("503 without an ElevenLabs key", async () => {
    delete process.env.ELEVENLABS_API_KEY;
    expect((await POST()).status).toBe(503);
  });

  it("200 mints a realtime scribe token with the key on the server", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ token: "sutkn_1" }), { status: 200 }));
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ token: "sutkn_1", sessionId: "sess-1", maxSeconds: 60 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe?max_session_duration_seconds=120");
    expect(init.method).toBe("POST");
    expect(init.headers["xi-api-key"]).toBe("xi-test");
  });

  it("502 when ElevenLabs fails, and opens no session", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
    expect((await POST()).status).toBe(502);
    expect(openVoiceSession).not.toHaveBeenCalled();
  });

  it("429 on the 7th session in 10 minutes", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ token: "t" }), { status: 200 }));
    for (let i = 0; i < 6; i++) expect((await POST()).status).toBe(200);
    expect((await POST()).status).toBe(429);
  });
});
