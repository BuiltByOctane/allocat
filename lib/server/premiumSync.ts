import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { CREDIT_PACKS, PREMIUM_SUBSCRIPTION, type PremiumPlan } from "@/lib/premium/plans";

/**
 * Brings one account's Premium in line with Adapty, which has already
 * verified the purchase with Google. Called by the webhook and right after a
 * purchase; both re-read the whole profile, so order and repeats don't matter.
 * The Adapty customer user id is always the AlloCat user id.
 * API: https://adapty.io/docs/api-adapty/operations/getProfile
 */

interface AdaptySubscription {
  store: string;
  store_product_id: string;
  store_base_plan_id?: string | null;
  /** The same for every renewal, and on every account Adapty shares it with. */
  store_original_transaction_id: string;
  environment?: string;
  originally_purchased_at: string;
  expires_at: string | null;
  renewal_cancelled_at?: string | null;
  billing_issue_detected_at?: string | null;
  is_in_grace_period?: boolean;
  cancellation_reason?: string | null;
}
interface AdaptyPurchase {
  purchase_id: string;
  store_product_id: string;
  store_transaction_id?: string | null;
  purchased_at: string;
  environment?: string;
  is_refund?: boolean;
}
export interface AdaptyProfile {
  subscriptions?: AdaptySubscription[] | null;
  non_subscriptions?: AdaptyPurchase[] | null;
}

export interface SubscriptionRow {
  plan: PremiumPlan;
  store: string;
  started_at: string;
  expires_at: string;
  will_renew: boolean;
  sandbox: boolean;
}

/** The Premium subscription that lasts longest, or null. */
export function pickSubscription(p: AdaptyProfile): SubscriptionRow | null {
  let best: SubscriptionRow | null = null;
  for (const s of p.subscriptions ?? []) {
    // Play reports the subscription id and the base plan separately.
    const [product, planInId] = s.store_product_id.split(":");
    const plan = s.store_base_plan_id ?? planInId;
    if (product !== PREMIUM_SUBSCRIPTION || (plan !== "monthly" && plan !== "yearly") || !s.expires_at) continue;
    const row: SubscriptionRow = {
      plan,
      store: s.store,
      started_at: s.originally_purchased_at,
      // A refund or cancellation sets expires_at to when access ended.
      expires_at: s.expires_at,
      will_renew: !s.renewal_cancelled_at && !s.billing_issue_detected_at && !s.cancellation_reason,
      sandbox: s.environment === "Sandbox",
    };
    if (!best || Date.parse(row.expires_at) > Date.parse(best.expires_at)) best = row;
  }
  return best;
}

export function packPurchases(p: AdaptyProfile): (AdaptyPurchase & { credits: number })[] {
  return (p.non_subscriptions ?? []).flatMap((n) =>
    CREDIT_PACKS[n.store_product_id] ? [{ ...n, credits: CREDIT_PACKS[n.store_product_id] }] : [],
  );
}

/** The profile, or null when Adapty has never seen this account (nothing bought). */
async function fetchProfile(userId: string): Promise<AdaptyProfile | null> {
  const key = process.env.ADAPTY_SECRET_KEY;
  if (!key) throw new Error("ADAPTY_SECRET_KEY is not set");
  const res = await fetch("https://api.adapty.io/api/v2/server-side-api/profile/", {
    headers: { Authorization: `Api-Key ${key}`, "adapty-customer-user-id": userId },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Adapty ${res.status}`);
  const body = (await res.json()) as { data?: AdaptyProfile };
  if (!body.data) throw new Error("Adapty sent no profile");
  return body.data;
}

/** Postgres foreign-key error: the AlloCat account was deleted. */
const GONE = "23503";

export interface SyncResult {
  /** This Google account has a running subscription, but another AlloCat account bought it. */
  otherAccount: boolean;
}

/**
 * Throws when anything could not be read or saved, so the webhook is sent again.
 * Adapty shares a subscription with every login used with the same Google
 * account, so only the account that claimed it first (the buyer) gets it.
 */
export async function syncPremium(userId: string): Promise<SyncResult> {
  const profile = (await fetchProfile(userId)) ?? {};
  const db = createServiceClient();

  const own: AdaptySubscription[] = [];
  const others: AdaptySubscription[] = [];
  for (const s of profile.subscriptions ?? []) {
    const { data, error } = await db.rpc("claim_subscription", {
      p_tx: s.store_original_transaction_id,
      p_user: userId,
    });
    if (error?.code === GONE) return { otherAccount: false };
    if (error) throw new Error(error.message);
    (data ? own : others).push(s);
  }

  const sub = pickSubscription({ subscriptions: own });
  const shared = pickSubscription({ subscriptions: others });
  const result = { otherAccount: !sub && !!shared && Date.parse(shared.expires_at) > Date.now() };
  const saved = sub
    ? await db
        .from("premium_subscriptions")
        .upsert({ user_id: userId, ...sub, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
    : // Nothing of its own (any more).
      await db.from("premium_subscriptions").delete().eq("user_id", userId);
  if (saved.error?.code === GONE) return result;
  if (saved.error) throw new Error(saved.error.message);

  for (const p of packPurchases(profile)) {
    const { error } = await db.rpc("grant_credit_pack", {
      p_id: p.purchase_id,
      p_user: userId,
      p_product: p.store_product_id,
      p_credits: p.credits,
      p_store_tx: p.store_transaction_id ?? null,
      p_purchased_at: p.purchased_at,
      p_sandbox: p.environment === "Sandbox",
    });
    if (error?.code === GONE) return result;
    if (error) throw new Error(error.message);
    // A refunded pack: what is left of it is taken back (once).
    if (p.is_refund) {
      const { error: revokeError } = await db.rpc("revoke_credit_pack", { p_tx: p.purchase_id });
      if (revokeError) throw new Error(revokeError.message);
    }
  }
  return result;
}
