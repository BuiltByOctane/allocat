import { createClient, getAuthedUser } from "@/lib/supabase/server";
import { AI_FEATURES, AI_TRIAL_LIMITS, type AiAccess, type AiFeature } from "@/lib/ai/access";

/** Loaded on use: server actions that only read access (insight, overspend) stay light to import. */
async function serviceClient() {
  const { createServiceClient } = await import("@/lib/supabase/service");
  return createServiceClient();
}

/**
 * AI Premium check, used by every AI route. Premium accounts pass; others
 * spend their one small free try (take_ai_trial, atomic in Postgres); with no
 * try left the request gets 402. A failed check refuses: a paid feature must
 * not open up because the database hiccuped.
 */

export async function getAiAccess(userId: string): Promise<AiAccess> {
  const supabase = await createClient();
  const [ent, tr] = await Promise.all([
    supabase.from("ai_entitlements").select("premium").eq("user_id", userId).maybeSingle(),
    supabase.from("ai_trials").select("feature, used").eq("user_id", userId),
  ]);
  const used = new Map((tr.data ?? []).map((t) => [t.feature, Number(t.used) || 0]));
  const trials = Object.fromEntries(
    AI_FEATURES.map((f) => [f, { used: Math.min(used.get(f) ?? 0, AI_TRIAL_LIMITS[f]), limit: AI_TRIAL_LIMITS[f] }]),
  ) as AiAccess["trials"];
  return { premium: !!ent.data?.premium, trials };
}

export function premiumRequired(feature: AiFeature): Response {
  return Response.json({ error: "premium_required", feature }, { status: 402 });
}

export async function requireAi(
  feature: AiFeature,
  opts: { ref?: string } = {},
): Promise<{ ok: true; premium: boolean; userId: string } | { ok: false; response: Response }> {
  const user = await getAuthedUser();
  if (!user) return { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) };

  const access = await getAiAccess(user.id).catch(() => null);
  if (access?.premium) return { ok: true, premium: true, userId: user.id };

  try {
    const { data, error } = await (await serviceClient()).rpc("take_ai_trial", {
      p_user: user.id,
      p_feature: feature,
      p_limit: AI_TRIAL_LIMITS[feature],
      p_ref: opts.ref ?? null,
    });
    if (!error && data === true) return { ok: true, premium: false, userId: user.id };
  } catch {
    // Refuse below.
  }
  return { ok: false, response: premiumRequired(feature) };
}

type Usage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
} | null;

/** Adds one request's usage to the admin cost log. Fire and forget: never throws. */
export async function recordAiCost(
  userId: string,
  feature: AiFeature,
  model: string,
  usage: Usage,
  audioSeconds = 0,
): Promise<void> {
  try {
    await (await serviceClient()).rpc("record_ai_cost", {
      p_user: userId,
      p_feature: feature,
      p_model: model,
      p_input: usage?.input_tokens ?? 0,
      p_output: usage?.output_tokens ?? 0,
      p_cache_read: usage?.cache_read_input_tokens ?? 0,
      p_cache_write: usage?.cache_creation_input_tokens ?? 0,
      p_audio_seconds: audioSeconds,
    });
  } catch (error) {
    console.error("[ai/cost] record failed", error instanceof Error ? error.message : error);
  }
}
