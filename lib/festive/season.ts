/**
 * Festive season rules — pure, so they're testable and reusable every year.
 * All dates are the device's local calendar (a decoration is about the user's
 * own December, not UTC).
 */

/** Dec 1 – Jan 6 inclusive, any year. */
export function isFestiveSeason(now: Date): boolean {
  const m = now.getMonth();
  return m === 11 || (m === 0 && now.getDate() <= 6);
}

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
