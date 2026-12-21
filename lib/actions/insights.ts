"use server";

/**
 * Thin AI wrapper: turns the client-computed weekly stats into one short
 * insight notification via Claude (Premium only). Returns null on any failure (no key,
 * unauthenticated, network/model error, malformed output) so the caller falls
 * back to the offline template. Does not touch the DB - the stats arrive from
 * IDB on the client; the auth check only gates use of the OpenRouter key.
 */
import { getAuthedUser } from "@/lib/supabase/server";
import { askClaudeJson } from "@/lib/server/claude";
import { getAiAccess } from "@/lib/server/aiAccess";
import { rateLimit } from "@/lib/server/rateLimit";
import {
  INSIGHT_SYSTEM,
  buildInsightPrompt,
  parseInsightContent,
  INSIGHT_SCHEMA,
} from "@/lib/ai/insightPrompt";
import type { InsightStats } from "@/lib/sms/insightStats";

export async function generateWeeklyInsight(
  stats: InsightStats,
): Promise<{ title: string; body: string } | null> {
  try {
    const user = await getAuthedUser();
    if (!user) return null;

    // The client caches the result for a week; anything above a handful per
    // hour is a loop, not a user.
    if (!rateLimit(`insight:${user.id}`, 5, 60 * 60 * 1000).ok) return null;

    // AI is Premium (spec 2026-12-21); everyone else gets the offline template.
    if (!(await getAiAccess(user.id)).premium) return null;

    const text = await askClaudeJson({
      feature: "notify",
      system: INSIGHT_SYSTEM,
      user: buildInsightPrompt(stats),
      schema: INSIGHT_SCHEMA,
      effort: "low",
    });
    return text ? parseInsightContent(text) : null;
  } catch {
    return null;
  }
}
