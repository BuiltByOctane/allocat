import type { GetWrappedResult, WrappedPayload } from "@/lib/wrapped/payload";

const KEY = "allocat-wrapped-2026";

function ls(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Last payload seen on this device, so a reopen renders offline. */
export function readWrappedCache(): WrappedPayload | null {
  try {
    const raw = ls()?.getItem(KEY);
    return raw ? (JSON.parse(raw) as WrappedPayload) : null;
  } catch {
    return null;
  }
}

export function writeWrappedCache(p: WrappedPayload): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* quota / private mode: the network copy still works */
  }
}

/** Sign-out: the cache holds the previous account's year. */
export function clearWrappedCache(): void {
  try {
    ls()?.removeItem(KEY);
  } catch {
    /* best effort */
  }
}

/**
 * A server failure or a momentary flag-read blip ("closed") must not replace
 * a story the device already has. Signed-out results always pass through.
 */
export function preferCached(res: GetWrappedResult, cached: WrappedPayload | null): GetWrappedResult {
  if (res.ok || res.reason === "unauthenticated" || !cached) return res;
  return { ok: true, data: cached };
}
