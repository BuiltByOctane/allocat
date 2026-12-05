/**
 * Festive greeting rules — pure, so they're testable. Not a visibility gate:
 * the decorations have no date window (see lib/hooks/useFestive.ts); this only
 * picks the dashboard subline on the big days, in the device's local calendar.
 */

export type FestiveDay = "christmas-eve" | "christmas" | "new-years-eve" | "new-year";

export function festiveDay(now: Date): FestiveDay | null {
  const m = now.getMonth();
  const d = now.getDate();
  if (m === 11 && d === 24) return "christmas-eve";
  if (m === 11 && d === 25) return "christmas";
  if (m === 11 && d === 31) return "new-years-eve";
  if (m === 0 && d === 1) return "new-year";
  return null;
}

/** Dashboard subline override for the big days; null = keep the usual line. */
export function festiveSubline(day: FestiveDay | null): string | null {
  switch (day) {
    case "christmas-eve":
      return "Merry Christmas Eve 🎄";
    case "christmas":
      return "Merry Christmas! 🎄";
    case "new-years-eve":
      return "Last day of the year ✨";
    case "new-year":
      return "Happy New Year! 🎉";
    default:
      return null;
  }
}
