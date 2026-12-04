/**
 * Offsets (seconds) for the count-up ticks: one per value, capped at `max`,
 * spaced with the same ease-out curve as the number (fast, then settling).
 */
export function tickTimes(duration: number, count: number, max = 14): number[] {
  const n = Math.min(Math.max(0, Math.floor(count)), max);
  if (n === 0) return [];
  if (n === 1) return [0];
  // Inverse of an ease-out-cubic: value progress p → time progress.
  const timeFor = (p: number) => 1 - Math.cbrt(1 - p);
  return Array.from({ length: n }, (_, i) => Number((timeFor(i / n) * duration).toFixed(4)));
}
