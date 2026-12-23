import type { QueryClient } from "@tanstack/react-query";

/**
 * First launch on a device (empty IndexedDB): screens mount while the first
 * pull is still running and cache what the empty database said (no profile,
 * a cycle computed from day 1). Queries default to staleTime Infinity, so
 * nothing would ever re-read them, and the warm-up prefetch would get those
 * same cached answers back. Once the pull lands, mark everything stale:
 * mounted screens re-read IDB now, the rest on their next visit.
 */
export async function refreshAfterFirstPull(qc: QueryClient): Promise<void> {
  await qc.invalidateQueries();
}
