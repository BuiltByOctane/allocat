import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
vi.mock("@/lib/supabase/server", () => ({ getAuthedUser: async () => user }));

const flags = { ai_enabled: true, voice_enabled: true };
vi.mock("@/lib/config/serverFlags", () => ({ getServerFlags: async () => flags }));

const openVoiceSession = vi.fn(() => "sess-1");
vi.mock("@/lib/server/voiceSessions", () => ({ openVoiceSession: (...a: unknown[]) => openVoiceSession(...(a as [])) }));

const access = { ok: true, premium: false };
const refund = vi.fn(async () => {});
const requireAi = vi.fn(async (feature: string, opts?: { ref?: string }) =>
  !opts?.ref || !user
    ? { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) }
    : access.ok
      ? { ok: true, premium: access.premium, userId: user.id, refund }
      : { ok: false, response: Response.json({ error: "premium_required", feature }, { status: 402 }) },
);
const recordAiCost = vi.fn(async () => {});
vi.mock("@/lib/server/aiAccess", () => ({
  requireAi: (f: string, o?: { ref?: string }) => requireAi(f, o),
  recordAiCost: (...a: unknown[]) => recordAiCost(...(a as [])),
}));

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
    requireAi.mockClear();
    refund.mockClear();
    recordAiCost.mockClear();
    access.ok = true;
    access.premium = false;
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

  it("502 when ElevenLabs fails, and hands out no session", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
    const res = await POST();
    expect(res.status).toBe(502);
    expect((await res.json()).sessionId).toBeUndefined();
    expect(refund).toHaveBeenCalledTimes(1);
  });

  it("429 on the 7th session in 10 minutes", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ token: "t" }), { status: 200 }));
    for (let i = 0; i < 6; i++) expect((await POST()).status).toBe(200);
    expect((await POST()).status).toBe(429);
  });

  it("402 when no free try is left, and asks ElevenLabs for nothing", async () => {
    access.ok = false;
    const res = await POST();
    expect(res.status).toBe(402);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("spends the try on this recording and logs its audio time", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ token: "t" }), { status: 200 }));
    const res = await POST();
    expect(res.status).toBe(200);
    expect(requireAi).toHaveBeenCalledWith("voice", { ref: "sess-1" });
    expect(recordAiCost).toHaveBeenCalledWith(expect.any(String), "voice", "elevenlabs-scribe", null, 60);
  });
});
