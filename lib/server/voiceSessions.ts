import "server-only";
import { VOICE_LIMITS } from "@/lib/ai/voice/spends";

/**
 * Voice log sessions, in memory per server instance. A session is opened when
 * the ElevenLabs token is minted and caps how many Claude parses it can make,
 * so one recording cannot fan out into unbounded model calls. Like the burst
 * limiter, this is per instance: good enough to stop runaway loops, not a
 * billing meter.
 */
const TTL_MS = 5 * 60_000;

interface VoiceSession {
  userId: string;
  parses: number;
  expiresAt: number;
}

const sessions = new Map<string, VoiceSession>();

function sweep(now: number) {
  for (const [id, s] of sessions) if (s.expiresAt <= now) sessions.delete(id);
}

export function openVoiceSession(userId: string): string {
  const now = Date.now();
  sweep(now);
  const id = crypto.randomUUID();
  sessions.set(id, { userId, parses: 0, expiresAt: now + TTL_MS });
  return id;
}

export function takeParse(sessionId: string, userId: string): boolean {
  const s = sessions.get(sessionId);
  if (!s || s.userId !== userId) return false;
  if (s.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return false;
  }
  if (s.parses >= VOICE_LIMITS.parsesPerSession) return false;
  s.parses += 1;
  return true;
}
