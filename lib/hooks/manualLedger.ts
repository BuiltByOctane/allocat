/**
 * Ledger rows written by hand (manual spends, Voice log, Bill log). A spend
 * from a bill or statement carries its own date; a date-only value is stored
 * at local noon so no timezone moves it to the day before or after. Rows
 * written together share a group id in the dedupe key, which a later
 * statement upload uses to see that a split payment is already logged.
 */
export function manualOccurredAt(occurredAt: string | null | undefined, now: Date): string {
  if (!occurredAt) return now.toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(occurredAt)) {
    const [y, m, d] = occurredAt.split("-").map(Number);
    return new Date(y, m - 1, d, 12).toISOString();
  }
  return occurredAt;
}

export function manualDedupeKey(groupId: string | null | undefined, uuid: string): string {
  return groupId ? `manual_${groupId}_${uuid}` : `manual_${uuid}`;
}
