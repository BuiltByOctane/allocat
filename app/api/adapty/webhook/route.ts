import { createHash, timingSafeEqual } from "node:crypto";
import { syncPremium } from "@/lib/server/premiumSync";

/**
 * Adapty webhook: a purchase, renewal, cancellation or refund happened. The
 * event only says which account to look at; what it owns is read back from
 * Adapty (lib/server/premiumSync.ts). A failure answers 500 so Adapty sends
 * it again. Adapty sends the Authorization header exactly as set in its
 * dashboard: "Bearer <ADAPTY_WEBHOOK_SECRET>".
 */
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash = (s: string) => createHash("sha256").update(s).digest();
// Adapty only accepts a JSON answer.
const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function POST(req: Request) {
  const secret = process.env.ADAPTY_WEBHOOK_SECRET;
  if (!secret) return json({ error: "not_configured" }, 503);
  // Hashed first so both sides have the same length.
  if (!timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) {
    return json({ error: "unauthorized" }, 401);
  }

  const body = (await req.json().catch(() => null)) as {
    event_type?: string;
    customer_user_id?: string | null;
  } | null;
  // Saving the webhook in Adapty sends {} and expects {} back.
  if (!body?.event_type) return json({});

  const userId = body.customer_user_id;
  if (!userId || !UUID.test(userId)) return json({ ok: true, skipped: "no_user" });

  try {
    await syncPremium(userId);
    return json({ ok: true });
  } catch (error) {
    console.error("[adapty/webhook] failed", body.event_type, error instanceof Error ? error.message : error);
    return json({ error: "failed" }, 500);
  }
}
