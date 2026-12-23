import "server-only";
import { mintSignedToken, verifySignedToken } from "./voiceSessions";

/**
 * Bill log document tokens. A free account's one Bill log try covers one
 * document, which a statement may send as several chunks. The first read
 * mints a token signed for "bill:<user>" (so a Voice log session id never
 * passes); later chunks send it. It lasts 15 minutes and covers 8 reads; the
 * read counter is per instance, a best-effort cap like Voice log parses.
 * The client never invents the id, so a used try can't be stretched forever.
 */
const TTL_MS = 15 * 60_000;
const MAX_READS = 8;

const reads = new Map<string, { count: number; expiresAt: number }>();

const subject = (userId: string) => `bill:${userId}`;

export function openBillDoc(userId: string): string {
  return mintSignedToken(subject(userId), TTL_MS);
}

/** Counts one read of the document; false when the token is invalid, expired or used up. */
export function takeBillDocRead(token: string, userId: string): boolean {
  const exp = verifySignedToken(token, subject(userId));
  if (exp === null) return false;
  const now = Date.now();
  for (const [t, r] of reads) if (r.expiresAt <= now) reads.delete(t);
  const r = reads.get(token) ?? { count: 0, expiresAt: exp };
  if (r.count >= MAX_READS) return false;
  r.count += 1;
  reads.set(token, r);
  return true;
}

export function __resetBillDocsForTests(): void {
  reads.clear();
}
