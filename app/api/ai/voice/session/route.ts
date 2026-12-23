import { getAuthedUser } from "@/lib/supabase/server";
import { getServerFlags } from "@/lib/config/serverFlags";
import { rateLimit } from "@/lib/server/rateLimit";
import { openVoiceSession } from "@/lib/server/voiceSessions";
import { recordAiCost, requireAi } from "@/lib/server/aiAccess";

/**
 * Voice log: start a recording. Mints an ElevenLabs single-use token for
 * realtime speech to text so the browser can stream the mic straight to
 * ElevenLabs without ever holding the API key. No daily limit (product
 * decision); the burst limiter and the 120 s token cap keep cost bounded.
 * Premium spends a credit; a free account's one try is this recording (ref = the new
 * session id, so its parses don't count again).
 */
export const runtime = "nodejs";

const TOKEN_URL =
  "https://api.elevenlabs.io/v1/single-use-token/realtime_scribe?max_session_duration_seconds=120";
const SESSIONS_PER_WINDOW = 6;
const WINDOW_MS = 10 * 60_000;
/** The client stops listening after this long. */
const MAX_SECONDS = 60;

export async function POST() {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const flags = await getServerFlags();
  if (!flags.ai_enabled || !flags.voice_enabled) return Response.json({ error: "off" }, { status: 403 });

  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return Response.json({ error: "not_configured" }, { status: 503 });

  const limited = rateLimit(`voice:${user.id}`, SESSIONS_PER_WINDOW, WINDOW_MS);
  if (!limited.ok) {
    return Response.json(
      { error: "busy" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

  const sessionId = openVoiceSession(user.id);
  const access = await requireAi("voice", { ref: sessionId });
  if (!access.ok) return access.response;
  const failed = async () => {
    await access.refund();
    return Response.json({ error: "provider" }, { status: 502 });
  };

  try {
    const res = await fetch(TOKEN_URL, { method: "POST", headers: { "xi-api-key": key } });
    if (!res.ok) {
      console.error("[voice/session] token failed", res.status);
      return failed();
    }
    const data = (await res.json()) as { token?: unknown };
    if (typeof data.token !== "string" || !data.token) return failed();
    // ElevenLabs bills by audio time; the recording stops at MAX_SECONDS.
    void recordAiCost(user.id, "voice", "elevenlabs-scribe", null, MAX_SECONDS);
    return Response.json({ token: data.token, sessionId, maxSeconds: MAX_SECONDS });
  } catch (error) {
    console.error("[voice/session] token error", error instanceof Error ? error.message : error);
    return failed();
  }
}
