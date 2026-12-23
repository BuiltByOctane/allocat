import { addDays, type ISODate, type PeriodRange } from "@/lib/budget/period";

/** A spend on a local calendar date. */
export interface DatedSpend {
  date: ISODate;
  amount: number;
}

export type CycleTiming = "past" | "current" | "future";

export function cycleTiming(range: PeriodRange, today: ISODate): CycleTiming {
  if (today < range.start) return "future";
  if (today > range.end) return "past";
  return "current";
}

/** Number of calendar days in an inclusive range. */
export function daysInRange(range: PeriodRange): number {
  let n = 1;
  for (let d = range.start; d < range.end && n < 400; d = addDays(d, 1)) n += 1;
  return n;
}

export function sumInRange(txns: DatedSpend[], range: PeriodRange): number {
  return txns.reduce((sum, t) => (t.date >= range.start && t.date <= range.end ? sum + t.amount : sum), 0);
}

/**
 * Running spend total per day of a budget cycle (Budget tab chart). Runs to
 * today in the current cycle, to the end in a past one, and is empty for a
 * future one. `spent` is the budget's own total (items' actual amounts): any of
 * it not explained by a dated transaction is put on day 1, so the line always
 * ends at the figure shown above it.
 */
export function spendSeries({
  range,
  today,
  txns,
  spent,
}: {
  range: PeriodRange;
  today: ISODate;
  txns: DatedSpend[];
  spent: number;
}): { days: number; totals: number[]; timing: CycleTiming } {
  const timing = cycleTiming(range, today);
  const days = daysInRange(range);
  if (timing === "future") return { days, totals: [], timing };

  const last = timing === "current" ? Math.min(days, daysInRange({ start: range.start, end: today })) : days;
  const perDay = new Array<number>(last).fill(0);
  let dated = 0;
  let day = 0;
  const dateIndex = new Map<ISODate, number>();
  for (let d = range.start; day < last; d = addDays(d, 1), day += 1) dateIndex.set(d, day);
  for (const t of txns) {
    const i = dateIndex.get(t.date);
    if (i === undefined) continue;
    perDay[i] += t.amount;
    dated += t.amount;
  }
  if (spent > dated) perDay[0] += spent - dated;

  let running = 0;
  return { days, totals: perDay.map((v) => (running += v)), timing };
}

/** Smooth curve through points without overshoot (monotone cubic, Fritsch–Carlson). */
export function smoothPath(points: [number, number][]): string {
  const n = points.length;
  const f = (v: number) => v.toFixed(1);
  if (n === 0) return "";
  if (n === 1) return `M ${f(points[0][0])} ${f(points[0][1])}`;
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    slopes.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  }
  const tangents = [slopes[0]];
  for (let i = 1; i < n - 1; i += 1) {
    tangents.push(slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2);
  }
  tangents.push(slopes[n - 2]);
  for (let i = 0; i < n - 1; i += 1) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i] / slopes[i];
    const b = tangents[i + 1] / slopes[i];
    const h = Math.hypot(a, b);
    if (h > 3) {
      tangents[i] = (3 * a * slopes[i]) / h;
      tangents[i + 1] = (3 * b * slopes[i]) / h;
    }
  }
  let path = `M ${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < n - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const dx = (x1 - x0) / 3;
    path += ` C ${f(x0 + dx)} ${f(y0 + tangents[i] * dx)} ${f(x1 - dx)} ${f(y1 - tangents[i + 1] * dx)} ${f(x1)} ${f(y1)}`;
  }
  return path;
}
