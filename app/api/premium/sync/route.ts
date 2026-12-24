import { getAuthedUser } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/server/rateLimit";
import { getPremiumState } from "@/lib/server/aiAccess";
import { syncPremium } from "@/lib/server/premiumSync";

/** After a purchase: read it back from Adapty now instead of waiting for the webhook. */
export const runtime = "nodejs";

export async function POST() {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const limited = rateLimit(`premium-sync:${user.id}`, 10, 60_000);
  if (!limited.ok) {
    return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limited.retryAfter) } });
  }
  let otherAccount: boolean;
  try {
    ({ otherAccount } = await syncPremium(user.id));
  } catch (error) {
    console.error("[premium/sync] failed", error instanceof Error ? error.message : error);
    return Response.json({ error: "failed" }, { status: 502 });
  }
  return Response.json({ ...(await getPremiumState(user.id)), otherAccount }, { headers: { "Cache-Control": "no-store" } });
}
