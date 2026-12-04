"use server";

import { randomBytes } from "node:crypto";
import { isAdminEmail } from "@/lib/admin/guard";
import { getServerFlags } from "@/lib/config/serverFlags";
import { createClient, getAuthedUser } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { parseStats } from "@/lib/wrapped/format";
import type { GetWrappedResult } from "@/lib/wrapped/payload";
import { PERSONA_IDS, personaCopy, pickPersona, type PersonaId } from "@/lib/wrapped/persona";
import { buildSlides, cardBlocks } from "@/lib/wrapped/slides";
import { needsRecompute } from "@/lib/wrapped/window";
import type { Json } from "@/lib/types/database";

/**
 * The user's Wrapped 2026. Stats come from the `wrapped_2026_stats()` RPC
 * (security invoker — it can only ever read the caller's rows) and are cached
 * in `wrapped_2026`, recomputed at most once per UTC day until the year ends.
 * The persona is chosen when the stats are computed and stored, so the public
 * card renders exactly what the user saw.
 *
 * Gated by the `wrapped_open` runtime flag; admins bypass it to QA on prod.
 * Called directly, not through the sync queue — Wrapped is read-only.
 */
export async function getWrapped(): Promise<GetWrappedResult> {
  const user = await getAuthedUser();
  if (!user) return { ok: false, reason: "unauthenticated" };

  const canPreview = isAdminEmail(user.email);
  if (!canPreview) {
    const flags = await getServerFlags();
    if (!flags.wrapped_open) return { ok: false, reason: "closed" };
  }

  try {
    const supabase = await createClient();
    const service = createServiceClient();
    const now = new Date();

    const { data: existing, error: readErr } = await service
      .from("wrapped_2026")
      .select("stats, persona, share_token, computed_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);

    let row = existing;
    if (!row || needsRecompute(row.computed_at, now)) {
      const { data: raw, error: rpcErr } = await supabase.rpc("wrapped_2026_stats");
      if (rpcErr) throw new Error(rpcErr.message);
      const stats = parseStats(raw);
      const persona = pickPersona(stats, now);
      const computed = { stats: raw as Json, persona: persona.id, computed_at: now.toISOString() };
      if (row) {
        // Refresh stats only — the share token never changes once minted.
        const { error: upErr } = await service.from("wrapped_2026").update(computed).eq("user_id", user.id);
        if (upErr) throw new Error(upErr.message);
        row = { ...row, ...computed };
      } else {
        // First open. Two tabs can race here: insert-if-absent, then read back
        // whichever token won, so both tabs share one working link.
        const { error: insErr } = await service
          .from("wrapped_2026")
          .upsert(
            { user_id: user.id, ...computed, share_token: randomBytes(32).toString("base64url") },
            { onConflict: "user_id", ignoreDuplicates: true },
          );
        if (insErr) throw new Error(insErr.message);
        const { data: won, error: wonErr } = await service
          .from("wrapped_2026")
          .select("stats, persona, share_token, computed_at")
          .eq("user_id", user.id)
          .single();
        if (wonErr) throw new Error(wonErr.message);
        row = won;
      }
    }

    const stats = parseStats(row.stats);
    // Render the stored id (same function as the public card) rather than
    // re-deciding, so what the user saw is what they share.
    const persona = PERSONA_IDS.includes(row.persona as PersonaId)
      ? personaCopy(row.persona as PersonaId, stats, now)
      : pickPersona(stats, now);
    const v = Date.parse(row.computed_at) || 0;
    return {
      ok: true,
      data: {
        stats,
        persona,
        slides: buildSlides(stats),
        card: cardBlocks(stats),
        shareUrl: `/api/wrapped/card/${row.share_token}?v=${v}`,
        canPreview,
      },
    };
  } catch (err) {
    console.error("[wrapped] getWrapped failed:", err);
    return { ok: false, reason: "error" };
  }
}
