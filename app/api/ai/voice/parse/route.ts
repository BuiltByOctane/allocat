import Anthropic from "@anthropic-ai/sdk";
import { aiModel, claude } from "@/lib/server/claude";
import { recordAiCost } from "@/lib/server/aiAccess";
import { getAuthedUser } from "@/lib/supabase/server";
import { getServerFlags } from "@/lib/config/serverFlags";
import { takeParse } from "@/lib/server/voiceSessions";
import { toVoiceLanguage, type VoiceLanguageCode } from "@/lib/ai/voice/languages";
import {
  buildSystemPrompt,
  buildUserMessage,
  SPENDS_SCHEMA,
  validateSpends,
  VOICE_LIMITS,
  type VoiceCandidateItem,
} from "@/lib/ai/voice/spends";

/**
 * Voice log: the transcript so far -> the spends in it (Claude, structured
 * output). A valid signed session is the Premium check: sessions are only
 * minted by /api/ai/voice/session, which checks Premium or spends the try. Reads no user data: it only matches against the items the client
 * sent, and nothing is written here; the client logs a spend only when the
 * user taps Allocate.
 */
export const runtime = "nodejs";


interface ParseBody {
  sessionId: string;
  transcript: string;
  items: VoiceCandidateItem[];
  allocated: { name: string; amount: number }[];
  currency: string;
  language: VoiceLanguageCode;
}

function readBody(raw: unknown): ParseBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.sessionId !== "string" || typeof b.transcript !== "string") return null;
  const transcript = b.transcript.trim();
  if (!transcript || transcript.length > VOICE_LIMITS.transcriptChars) return null;
  if (!Array.isArray(b.items) || b.items.length > VOICE_LIMITS.items) return null;
  const items: VoiceCandidateItem[] = [];
  for (const i of b.items) {
    if (!i || typeof i !== "object") return null;
    const it = i as Record<string, unknown>;
    if (typeof it.id !== "string" || typeof it.name !== "string" || typeof it.category !== "string") return null;
    items.push({ id: it.id, name: it.name.slice(0, 80), category: it.category.slice(0, 40) });
  }
  const allocated = Array.isArray(b.allocated)
    ? b.allocated
        .filter(
          (a): a is { name: string; amount: number } =>
            !!a && typeof a === "object" && typeof (a as { name?: unknown }).name === "string" && typeof (a as { amount?: unknown }).amount === "number",
        )
        .slice(0, 50)
        .map((a) => ({ name: a.name.slice(0, 80), amount: a.amount }))
    : [];
  const currency = typeof b.currency === "string" && /^[A-Z]{3}$/.test(b.currency) ? b.currency : "INR";
  return { sessionId: b.sessionId, transcript, items, allocated, currency, language: toVoiceLanguage(b.language) };
}

export async function POST(request: Request) {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const flags = await getServerFlags();
  if (!flags.ai_enabled || !flags.voice_enabled) return Response.json({ error: "off" }, { status: 403 });

  const body = readBody(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "bad_request" }, { status: 400 });

  if (!takeParse(body.sessionId, user.id)) return Response.json({ error: "session_limit" }, { status: 429 });

  try {
    const model = aiModel("voice");
    const response = await claude().messages.create({
      model,
      max_tokens: 2000,
      system: buildSystemPrompt(body.currency),
      messages: [{ role: "user", content: buildUserMessage(body.transcript, body.items, body.allocated, body.language) }],
      output_config: { effort: "low", format: { type: "json_schema", schema: SPENDS_SCHEMA } },
    });
    void recordAiCost(user.id, "voice", model, response.usage);
    if (response.stop_reason === "refusal") return Response.json({ error: "model" }, { status: 502 });
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return Response.json({ error: "model" }, { status: 502 });
    const spends = validateSpends(JSON.parse(text.text), body.items);
    return Response.json({ spends });
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error("[voice/parse] model error", error.status);
    else console.error("[voice/parse] failed", error instanceof Error ? error.message : error);
    return Response.json({ error: "model" }, { status: 502 });
  }
}
