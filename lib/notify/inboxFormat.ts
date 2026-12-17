/**
 * Labels for the local notification inbox (v2 notifications.html): rows show a
 * clock time today, a weekday within the last week, a short date before that;
 * groups are "Today", "Yesterday" or the full date. Pure — `now` and `locale`
 * are passed in so the output is deterministic.
 */

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Whole calendar days between `ms` and `now` (0 = same day, 1 = yesterday). */
export function calendarDaysAgo(ms: number, now: number): number {
  return Math.round((startOfDay(now) - startOfDay(ms)) / 86_400_000);
}

export function notificationTime(ms: number, now: number, locale?: string): string {
  const d = new Date(ms);
  const days = calendarDaysAgo(ms, now);
  if (days <= 0) return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(locale, { weekday: "short" });
  return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

export function notificationGroup(ms: number, now: number, locale?: string): string {
  const days = calendarDaysAgo(ms, now);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

/** Consecutive (newest-first) rows bucketed under their group label, order kept. */
export function groupByLabel<T>(rows: T[], labelOf: (row: T) => string): { label: string; items: T[] }[] {
  const out: { label: string; items: T[] }[] = [];
  const index = new Map<string, number>();
  for (const row of rows) {
    const label = labelOf(row);
    let pos = index.get(label);
    if (pos === undefined) {
      pos = out.length;
      index.set(label, pos);
      out.push({ label, items: [] });
    }
    out[pos].items.push(row);
  }
  return out;
}
