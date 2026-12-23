"use server";

/**
 * AI overspend message with static fallback.
 *
 * `generateOverspendMessage(d)` calls Claude (Premium only) and returns a NotifMessage, or
 * null on ANY failure (no key, unauthenticated, network error, bad output, timeout).
 *
 * `resolveOverspendMessage(ctx)` is what server call sites use: AI when available,
 * exact static pool message (pickOverspendMessage) otherwise.
 */

import { getAuthedUser } from "@/lib/supabase/server";
import { askClaudeJson } from "@/lib/server/claude";
import { getAiAccess } from "@/lib/server/aiAccess";
import {
  OVERSPEND_SYSTEM,
  buildOverspendPrompt,
  parseOverspendContent,
  OVERSPEND_SCHEMA,
  toDerived,
  type OverspendDerived,
} from "@/lib/ai/overspendPrompt";
import {
  pickOverspendMessage,
  type OverspendCtx,
  type NotifMessage,
} from "@/lib/notify/messages";

// NOTE: this file is "use server" - every EXPORT must be an async function.
// Pure helpers (toDerived) live in lib/ai/overspendPrompt.ts; module-local
// non-exported helpers (constants) are allowed.
/** Claude at low effort needs a few seconds; past this the static message is used. */
const AI_TIMEOUT_MS = 4000;

export async function generateOverspendMessage(
  d: OverspendDerived,
): Promise<NotifMessage | null> {
  try {
    const user = await getAuthedUser();
    if (!user) return null;
    // AI is Premium (spec 2026-12-21); everyone else gets the static pool message.
    if (!(await getAiAccess(user.id)).premium) return null;

    const text = await askClaudeJson({
      feature: "notify",
      system: OVERSPEND_SYSTEM,
      user: buildOverspendPrompt(d),
      schema: OVERSPEND_SCHEMA,
      effort: "low",
      maxTokens: 400,
      timeoutMs: AI_TIMEOUT_MS,
    });
    return text ? parseOverspendContent(text) : null;
  } catch {
    return null; // ANY failure → null → caller uses static
  }
}

/** Server call sites use this: AI when available, exact static pool message otherwise. */
export async function resolveOverspendMessage(
  ctx: OverspendCtx,
): Promise<NotifMessage> {
  const ai = await generateOverspendMessage(toDerived(ctx)).catch(() => null);
  return ai ?? pickOverspendMessage(ctx);
}
