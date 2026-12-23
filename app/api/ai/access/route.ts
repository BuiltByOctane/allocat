import { getAuthedUser } from "@/lib/supabase/server";
import { getPremiumState } from "@/lib/server/aiAccess";

/** The signed-in account's Premium state, credits and free tries. */
export async function GET() {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await getPremiumState(user.id), { headers: { "Cache-Control": "no-store" } });
}
