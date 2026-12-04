import { createServiceClient } from "@/lib/supabase/service";
import { rateLimit } from "@/lib/server/rateLimit";
import { resolveCardToken } from "@/lib/wrapped/card-token";
import { renderCard } from "./render";

/**
 * Public Wrapped share image, addressed by an unguessable token so Android's
 * open-in-Chrome flow works without the app's session. 404 for malformed,
 * unknown or expired (after 2027-01-31) tokens.
 */
export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`wrapped-card:${ip}`, 60, 60_000).ok) return new Response(null, { status: 429 });

  const { token } = await ctx.params;
  const now = new Date();
  const row = await resolveCardToken(token, now, async (t) => {
    const { data } = await createServiceClient()
      .from("wrapped_2026")
      .select("stats, persona")
      .eq("share_token", t)
      .maybeSingle();
    return data;
  });
  if (!row) return new Response(null, { status: 404 });

  return renderCard(row.stats, row.persona, now);
}
