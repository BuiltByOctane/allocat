/** Wrapped is hard-coded to one year; generalise only if it earns a second run. */
export const WRAPPED_YEAR = 2026;

/** Dashboard card / Profile row window, in the device's local calendar. */
export function isInEntryWindow(now: Date): boolean {
  const start = new Date(2026, 11, 15); // Dec 15 2026, local midnight
  const end = new Date(2027, 0, 16); // exclusive: through Jan 15 2027
  return now >= start && now < end;
}

/** Public share-card links stop resolving after Jan 31 2027 (UTC). */
export function isTokenLive(now: Date): boolean {
  return now.getTime() < Date.UTC(2027, 1, 1);
}

/**
 * Recompute the cached stats at most once per UTC day until the entry window
 * closes (Jan 15 2027), so December's cycle, spends and net worth land even
 * for someone who first opened Wrapped on Dec 16. Stats stay scoped to 2026;
 * after Jan 15 the snapshot is frozen.
 */
export function needsRecompute(computedAt: string | null, now: Date): boolean {
  if (!computedAt) return true;
  if (now.getTime() >= Date.UTC(2027, 0, 16)) return false;
  return computedAt.slice(0, 10) < now.toISOString().slice(0, 10);
}
