import { getAuthedUser } from "@/lib/supabase/server";
import { getAiAccess } from "@/lib/server/aiAccess";

/** The signed-in account's AI Premium state and free tries (for locked cards). */
export async function GET() {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await getAiAccess(user.id), { headers: { "Cache-Control": "no-store" } });
}
