"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/guard";
import { ADMIN_CREDIT_PRODUCT } from "@/lib/admin/queries";
import { createServiceClient } from "@/lib/supabase/service";
import { syncPremium } from "@/lib/server/premiumSync";

/**
 * Admin subscription operations. A Play subscription itself is cancelled or
 * refunded in Play Console (Google owns the money); these bring our copy in
 * line and hand out credits. Every action re-runs requireAdmin().
 */

type Result = { ok: true } | { error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Most credits one admin grant may add. */
const MAX_GRANT = 1000;

function refresh(userId: string) {
  revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin/subscriptions");
  revalidatePath("/admin");
}

/** Reads the account's purchases from Adapty again (after a refund, a cancellation or a missed webhook). */
export async function resyncSubscription(userId: string): Promise<Result> {
  await requireAdmin();
  if (!UUID.test(userId)) return { error: "Bad user id" };
  try {
    await syncPremium(userId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Sync failed" };
  }
  refresh(userId);
  return { ok: true };
}

/**
 * Adds pack credits to an account (goodwill, a failed purchase). Saved as a
 * credit pack with its own product id, so it is added exactly once and never
 * counted as a sale.
 */
export async function grantCredits(userId: string, credits: number): Promise<Result> {
  await requireAdmin();
  if (!UUID.test(userId)) return { error: "Bad user id" };
  if (!Number.isInteger(credits) || credits < 1 || credits > MAX_GRANT) {
    return { error: `Credits must be a whole number from 1 to ${MAX_GRANT}` };
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (createServiceClient() as any).rpc("grant_credit_pack", {
    p_id: `admin_${crypto.randomUUID()}`,
    p_user: userId,
    p_product: ADMIN_CREDIT_PRODUCT,
    p_credits: credits,
    p_store_tx: null,
    p_purchased_at: new Date().toISOString(),
    p_sandbox: false,
  });
  if (error) return { error: error.message };
  if (!data) return { error: "Credits were not added" };
  refresh(userId);
  return { ok: true };
}
