import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { VOICE_LIMITS } from "@/lib/ai/voice/spends";

/**
 * Voice log sessions. The id is signed (user, expiry, nonce) so any server
 * instance can verify it: the session and parse requests may land on
 * different instances. The parse counter is per instance (in memory), a
 * best-effort cap that stops runaway loops and never refuses a valid session
 * just because this instance did not mint it.
 */
const TTL_MS = 5 * 60_000;

/** Process-local fallback when no secret is configured (single instance only). */
const LOCAL_SECRET = randomBytes(32).toString("hex");

function secret(): string {
  return process.env.VOICE_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || LOCAL_SECRET;
}

function sign(subject: string, exp: number, nonce: string): string {
  return createHmac("sha256", secret()).update(`${subject}.${exp}.${nonce}`).digest("base64url");
}

/**
 * A signed, expiring token for `subject` (`exp.nonce.sig`). Voice log uses the
 * user id as subject; other features prefix it (e.g. "bill:<user>") so one
 * feature's token never verifies as another's.
 */
export function mintSignedToken(subject: string, ttlMs: number): string {
  const exp = Date.now() + ttlMs;
  const nonce = randomBytes(9).toString("base64url");
  return `${exp}.${nonce}.${sign(subject, exp, nonce)}`;
}

/** The token's expiry (ms) when it is valid for `subject` and not expired, else null. */
export function verifySignedToken(token: string, subject: string): number | null {
  const [expText, nonce, sig, extra] = token.split(".");
  const exp = Number(expText);
  if (extra !== undefined || !Number.isFinite(exp) || !nonce || !sig) return null;
  const expected = Buffer.from(sign(subject, exp, nonce));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (exp <= Date.now()) return null;
  return exp;
}

const counts = new Map<string, { parses: number; expiresAt: number }>();

function sweep(now: number) {
  for (const [id, c] of counts) if (c.expiresAt <= now) counts.delete(id);
}

export function openVoiceSession(userId: string): string {
  return mintSignedToken(userId, TTL_MS);
}

/** Whether a Voice log session id is valid for this user (no parse counted). */
export function isVoiceSession(sessionId: string, userId: string): boolean {
  return verifySignedToken(sessionId, userId) !== null;
}

function verify(sessionId: string, userId: string): number | null {
  return verifySignedToken(sessionId, userId);
}

export function takeParse(sessionId: string, userId: string): boolean {
  const exp = verify(sessionId, userId);
  if (exp === null) return false;
  const now = Date.now();
  sweep(now);
  const c = counts.get(sessionId) ?? { parses: 0, expiresAt: exp };
  if (c.parses >= VOICE_LIMITS.parsesPerSession) return false;
  c.parses += 1;
  counts.set(sessionId, c);
  return true;
}

export function __resetVoiceSessionsForTests(): void {
  counts.clear();
}
