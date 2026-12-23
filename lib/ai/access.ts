/**
 * AI Premium: which AI features exist, how big each free try is, and the
 * trial rule the database applies (`take_ai_trial`, migration
 * 20261221000000_ai_premium.sql). Shared by the server check and the client
 * card badges. See docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md.
 */
import type { CreditState, PremiumPlan } from "@/lib/premium/plans";

export type AiFeature = "chat" | "voice" | "bill";

export const AI_FEATURES: AiFeature[] = ["chat", "voice", "bill"];

/** One small free try per account (user decision): 5 Planner messages, 1 recording, 1 document. */
export const AI_TRIAL_LIMITS: Record<AiFeature, number> = { chat: 5, voice: 1, bill: 1 };

export interface TrialRow {
  used: number;
  /** The recording or document the last counted use belongs to. */
  ref: string | null;
}

export interface AiAccess {
  premium: boolean;
  trials: Record<AiFeature, { used: number; limit: number }>;
}

/** What the app shows: access plus the plan and credits (from /api/ai/access). */
export interface PremiumState extends AiAccess {
  /** Also the Adapty customer user id. */
  userId: string;
  /** The Play subscription; null when an admin granted Premium, or for a free account. */
  subscription: { plan: PremiumPlan; expiresAt: string; willRenew: boolean } | null;
  credits: CreditState | null;
  /** Founding members see their own first-year price. */
  founder: boolean;
}

/**
 * Pure mirror of `take_ai_trial`: the same recording or document (non-null
 * ref) is let through without counting again; otherwise a use counts while
 * under the limit.
 */
export function trialDecision(
  row: TrialRow | null,
  limit: number,
  ref: string | null,
): { allowed: boolean; next: TrialRow } {
  const cur = row ?? { used: 0, ref: null };
  if (ref !== null && cur.ref === ref) return { allowed: true, next: cur };
  if (cur.used >= limit) return { allowed: false, next: cur };
  return { allowed: true, next: { used: cur.used + 1, ref } };
}
