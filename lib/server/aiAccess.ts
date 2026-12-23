import { createClient, getAuthedUser } from "@/lib/supabase/server";
import { AI_FEATURES, AI_TRIAL_LIMITS, type AiAccess, type AiFeature, type PremiumState } from "@/lib/ai/access";
import {
  creditDay,
  creditPeriod,
  creditState,
  DAILY_CREDITS,
  DEFAULT_COST,
  MONTHLY_CREDITS,
  type PremiumPlan,
} from "@/lib/premium/plans";

/** Loaded on use: server actions that only read access (insight, overspend) stay light to import. */
async function serviceClient() {
  const { createServiceClient } = await import("@/lib/supabase/service");
  return createServiceClient();
}

/**
 * AI Premium check, used by every AI route. Premium accounts (a Play
 * subscription or an admin grant) spend credits (take_ai_credits); others
 * spend their one small free try (take_ai_trial). Both are atomic in
 * Postgres. With nothing left the request gets 402. A failed check refuses:
 * a paid feature must not open up because the database hiccuped.
 */

/** A renewing subscription stays on this long past its end, so a late renewal notice locks nobody out. */
const RENEWAL_LEEWAY_MS = 6 * 3_600_000;
/** Play test subscriptions renew every few minutes, so their leeway is short too. */
const SANDBOX_LEEWAY_MS = 10 * 60_000;
/**
 * A stored subscription past its end (but still marked renewing) is checked
 * with Adapty again at most this often. The webhook normally reports the
 * renewal or the end; this covers a webhook that never arrives, which would
 * otherwise leave an ended subscription on until the leeway runs out, or cut
 * off one that renewed.
 */
const RECHECK_EVERY_MS = 5 * 60_000;
/** Past this long after its end a subscription is not checked again. */
const RECHECK_WINDOW_MS = 3 * 86_400_000;
/** Per instance: a failing Adapty is not asked again on every request. */
const lastRecheck = new Map<string, number>();

interface StoredSubscription {
  plan: string;
  started_at: string;
  expires_at: string;
  will_renew: boolean;
  sandbox?: boolean | null;
  updated_at?: string | null;
}

/** Whether `s` is on now (its end, plus the leeway while it says it renews). */
export function subscriptionActive(s: StoredSubscription | null, now: number): s is StoredSubscription {
  if (!s) return false;
  const leeway = s.will_renew ? (s.sandbox ? SANDBOX_LEEWAY_MS : RENEWAL_LEEWAY_MS) : 0;
  return Date.parse(s.expires_at) + leeway > now;
}

/** Whether to read `s` back from Adapty before trusting it. */
export function needsRecheck(s: StoredSubscription | null, now: number): boolean {
  if (!s?.will_renew) return false;
  const end = Date.parse(s.expires_at);
  if (end > now || end + RECHECK_WINDOW_MS <= now) return false;
  // An unreadable date counts as never checked.
  const checked = s.updated_at ? Date.parse(s.updated_at) : 0;
  return !(checked + RECHECK_EVERY_MS > now);
}
/** Credit months of an admin grant with no date count from here. */
const FALLBACK_ANCHOR = "2026-12-01T00:00:00Z";

interface Loaded extends AiAccess {
  subscription: PremiumState["subscription"];
  /** Day the credit months count from. */
  anchor: Date;
}

const SUB_COLUMNS = "plan, started_at, expires_at, will_renew, sandbox, updated_at";

/**
 * Reads the subscription row, first bringing it up to date from Adapty when
 * it has run past its end. Any failure keeps the stored row.
 */
async function loadSubscription(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<StoredSubscription | null> {
  const read = async () =>
    (await supabase.from("premium_subscriptions").select(SUB_COLUMNS).eq("user_id", userId).maybeSingle())
      .data as StoredSubscription | null;
  const stored = await read();
  const now = Date.now();
  if (!needsRecheck(stored, now) || (lastRecheck.get(userId) ?? 0) + RECHECK_EVERY_MS > now) return stored;
  lastRecheck.set(userId, now);
  try {
    const { syncPremium } = await import("./premiumSync");
    await syncPremium(userId);
    return await read();
  } catch (error) {
    console.error("[ai/access] recheck failed", error instanceof Error ? error.message : error);
    return stored;
  }
}

async function load(userId: string): Promise<Loaded> {
  const supabase = await createClient();
  const [ent, tr, s] = await Promise.all([
    supabase.from("ai_entitlements").select("premium, granted_at").eq("user_id", userId).maybeSingle(),
    supabase.from("ai_trials").select("feature, used").eq("user_id", userId),
    loadSubscription(supabase, userId),
  ]);
  const used = new Map((tr.data ?? []).map((t) => [t.feature, Number(t.used) || 0]));
  const trials = Object.fromEntries(
    AI_FEATURES.map((f) => [f, { used: Math.min(used.get(f) ?? 0, AI_TRIAL_LIMITS[f]), limit: AI_TRIAL_LIMITS[f] }]),
  ) as AiAccess["trials"];

  const active = subscriptionActive(s, Date.now());
  return {
    premium: active || !!ent.data?.premium,
    trials,
    subscription: active
      ? { plan: s.plan as PremiumPlan, expiresAt: s.expires_at, willRenew: s.will_renew }
      : null,
    anchor: new Date(active ? s.started_at : (ent.data?.granted_at ?? FALLBACK_ANCHOR)),
  };
}

export async function getAiAccess(userId: string): Promise<AiAccess> {
  const { premium, trials } = await load(userId);
  return { premium, trials };
}

/**
 * Founder pricing comes from the `founding_members` ledger (service role only),
 * never from `profiles.founding_member_since`: that profile mirror sits on a
 * row the user can update, so trusting it would let anyone unlock the founder
 * offers. Any error reads as "not a founder".
 */
async function isFounder(userId: string): Promise<boolean> {
  try {
    const { data, error } = await (await serviceClient())
      .from("founding_members")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    return !error && !!data;
  } catch {
    return false;
  }
}

/** Everything the Premium screen shows. */
export async function getPremiumState(userId: string): Promise<PremiumState> {
  const supabase = await createClient();
  const [{ anchor, ...access }, account, founder] = await Promise.all([
    load(userId),
    supabase
      .from("credit_accounts")
      .select("period_start, period_used, day, day_used, pack_balance")
      .eq("user_id", userId)
      .maybeSingle(),
    isFounder(userId),
  ]);
  return {
    ...access,
    userId,
    credits: access.premium ? creditState(account.data, anchor, new Date()) : null,
    founder,
  };
}

export function premiumRequired(feature: AiFeature, reason?: "monthly" | "daily"): Response {
  return Response.json({ error: "premium_required", feature, ...(reason ? { reason } : {}) }, { status: 402 });
}

type Granted = {
  ok: true;
  premium: boolean;
  userId: string;
  /** Gives the credits back when the AI action failed. Never throws; does nothing for a free try. */
  refund(): Promise<void>;
};

export async function requireAi(
  feature: AiFeature,
  opts: { ref?: string; cost?: number } = {},
): Promise<Granted | { ok: false; response: Response }> {
  const user = await getAuthedUser();
  if (!user) return { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) };

  const access = await load(user.id).catch(() => null);
  if (access?.premium) return takeCredits(user.id, feature, opts.cost ?? DEFAULT_COST[feature], access.anchor);

  try {
    const { data, error } = await (await serviceClient()).rpc("take_ai_trial", {
      p_user: user.id,
      p_feature: feature,
      p_limit: AI_TRIAL_LIMITS[feature],
      p_ref: opts.ref ?? null,
    });
    if (!error && data === true) return { ok: true, premium: false, userId: user.id, refund: async () => {} };
  } catch {
    // Refuse below.
  }
  return { ok: false, response: premiumRequired(feature) };
}

async function takeCredits(
  userId: string,
  feature: AiFeature,
  cost: number,
  anchor: Date,
): Promise<Granted | { ok: false; response: Response }> {
  const now = new Date();
  try {
    const { data, error } = await (await serviceClient()).rpc("take_ai_credits", {
      p_user: userId,
      p_feature: feature,
      p_cost: cost,
      p_monthly: MONTHLY_CREDITS,
      p_daily: DAILY_CREDITS,
      p_period_start: creditPeriod(anchor, now).start.toISOString(),
      p_day: creditDay(now),
    });
    if (error) throw new Error(error.message);
    const res = data as { ok: boolean; id?: string; reason?: "monthly" | "daily" };
    if (!res.ok) return { ok: false, response: premiumRequired(feature, res.reason) };
    return { ok: true, premium: true, userId, refund: () => refundCredits(res.id) };
  } catch (error) {
    // A Premium account must not be told to subscribe because the check broke.
    console.error("[ai/credits] check failed", error instanceof Error ? error.message : error);
    return { ok: false, response: Response.json({ error: "unavailable" }, { status: 503 }) };
  }
}

async function refundCredits(id: string | undefined): Promise<void> {
  if (!id) return;
  try {
    const { error } = await (await serviceClient()).rpc("refund_ai_credits", { p_id: id });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("[ai/credits] refund failed", error instanceof Error ? error.message : error);
  }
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
