import "server-only";
import { mintSignedToken, verifySignedToken } from "./voiceSessions";

/**
 * Budget planning tokens. A free account's one chat try covers the whole
 * planning flow: the questions call mints a token signed for "plan:<user>"
 * (so a Bill log or Voice log token never passes), and the question retries
 * plus the Planner call that makes the plan send it back instead of spending
 * another try. It lasts 30 minutes and covers 4 uses; the use counter is per
 * instance, a best-effort cap like Bill log documents.
 * Spec: docs/superpowers/specs/2026-12-21-budget-planning-interview-design.md (Trial cost).
 */
const TTL_MS = 30 * 60_000;
const MAX_USES = 4;

const uses = new Map<string, { count: number; expiresAt: number }>();

const subject = (userId: string) => `plan:${userId}`;

export function openPlan(userId: string): string {
  return mintSignedToken(subject(userId), TTL_MS);
}

/** Counts one use of the token; false when it is invalid, expired or used up. */
export function takePlanUse(token: string, userId: string): boolean {
  const exp = verifySignedToken(token, subject(userId));
  if (exp === null) return false;
  const now = Date.now();
  for (const [t, u] of uses) if (u.expiresAt <= now) uses.delete(t);
  const u = uses.get(token) ?? { count: 0, expiresAt: exp };
  if (u.count >= MAX_USES) return false;
  u.count += 1;
  uses.set(token, u);
  return true;
}

export function __resetPlanTokensForTests(): void {
  uses.clear();
}
