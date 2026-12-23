"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/guard";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Admin AI Premium operations. Premium is granted by hand until billing
 * exists (spec 2026-12-21). Every action re-runs requireAdmin().
 */

type Result = { ok: true } | { error: string };

export async function setAiPremium(userId: string, premium: boolean, note?: string): Promise<Result> {
  const admin = await requireAdmin();
  const now = new Date().toISOString();
  const { error } = await createServiceClient()
    .from("ai_entitlements")
    .upsert(
      {
        user_id: userId,
        premium,
        source: "admin",
        granted_at: premium ? now : null,
        granted_by: admin.email ?? null,
        note: note?.trim() || null,
        updated_at: now,
      },
      { onConflict: "user_id" },
    );
  if (error) return { error: error.message };
  revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin");
  return { ok: true };
}

/** Gives the account its free tries back. */
export async function resetAiTrials(userId: string): Promise<Result> {
  await requireAdmin();
  const { error } = await createServiceClient().from("ai_trials").delete().eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/users/${userId}`);
  return { ok: true };
}
