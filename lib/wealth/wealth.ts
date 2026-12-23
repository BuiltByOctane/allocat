/**
 * Pure helpers for the Wealth tab (Net worth / Debt / Goals) and its detail
 * pages: the hero trend line, the holdings list and money lent to friends.
 */

/* ---------- Trend line ---------- */

export interface TrendPath {
  line: string;
  area: string;
  end: { x: number; y: number };
}

/**
 * Smooth SVG path through `values` (oldest first) in a `width`×`height` box:
 * highest value at `top`, lowest at `height - bottom`, last point `right` px
 * in from the edge (room for the end dot). Null below two points.
 */
export function trendPath(
  values: number[],
  { width = 358, height = 76, top = 10, bottom = 14, right = 20 } = {},
): TrendPath | null {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length < 2) return null;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min;
  const usableW = width - right;
  const usableH = height - top - bottom;
  const pts = finite.map((v, i) => ({
    x: (i / (finite.length - 1)) * usableW,
    y: span === 0 ? top + usableH / 2 : top + (1 - (v - min) / span) * usableH,
  }));
  const f = (n: number) => n.toFixed(1);
  let line = `M ${f(pts[0].x)},${f(pts[0].y)}`;
  // Catmull-Rom → cubic Bézier (tension 1/6), clamped at the ends.
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    line += ` C ${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(p2.x)},${f(p2.y)}`;
  }
  const end = pts[pts.length - 1];
  const area = `${line} L ${f(end.x)},${height} L 0,${height} Z`;
  return { line, area, end };
}

/* ---------- Holdings ---------- */

export interface HoldingAsset {
  id: string;
  value: number;
  is_goal?: boolean | null;
}

export type Holding<A extends HoldingAsset> =
  | { kind: "asset"; asset: A; value: number; share: number }
  | { kind: "goals"; count: number; value: number; share: number };

/**
 * Holdings as the Wealth tab lists them: every non-goal asset on its own row,
 * all goals folded into one "Goals" row, largest first. `share` is 0–1 of
 * total assets (goals included).
 */
export function buildHoldings<A extends HoldingAsset>(assets: A[]): { rows: Holding<A>[]; total: number } {
  const total = assets.reduce((s, a) => s + Math.max(0, a.value), 0);
  const share = (v: number) => (total > 0 ? Math.max(0, v) / total : 0);
  const goals = assets.filter((a) => a.is_goal);
  const rows: Holding<A>[] = assets
    .filter((a) => !a.is_goal)
    .map((asset) => ({ kind: "asset" as const, asset, value: asset.value, share: share(asset.value) }));
  if (goals.length > 0) {
    const value = goals.reduce((s, g) => s + g.value, 0);
    rows.push({ kind: "goals", count: goals.length, value, share: share(value) });
  }
  rows.sort((a, b) => b.value - a.value);
  return { rows, total };
}

/** Whole percent for "27% of assets"; a non-zero share never rounds to 0. */
export function sharePercent(share: number): number {
  if (!(share > 0)) return 0;
  return Math.max(1, Math.round(share * 100));
}

/* ---------- Money lent ---------- */

export interface LendLike {
  name: string;
  principal: number;
  totalPaid: number;
  isClosed: boolean;
  expectedPayoffDate?: string | null;
}

export function lendLeft(lend: LendLike): number {
  return lend.isClosed ? 0 : Math.max(0, lend.principal - lend.totalPaid);
}

export function isLendSettled(lend: LendLike): boolean {
  return lend.isClosed || lendLeft(lend) === 0;
}

/** "YYYY-MM-DD" (or an ISO timestamp) → local midnight, or null. */
export function parseDay(value?: string | null): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function isLendOverdue(lend: LendLike, today: Date): boolean {
  const due = parseDay(lend.expectedPayoffDate);
  return Boolean(due) && !isLendSettled(lend) && due! < startOfDay(today);
}

/** "Settled", "No return date", "Due 15 Jan" or "Overdue since 20 Dec". */
export function lendDueLabel(lend: LendLike, today: Date, formatDay: (d: Date) => string): string {
  if (isLendSettled(lend)) return "Settled";
  const due = parseDay(lend.expectedPayoffDate);
  if (!due) return "No return date";
  return isLendOverdue(lend, today) ? `Overdue since ${formatDay(due)}` : `Due ${formatDay(due)}`;
}

export function lendInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => [...part][0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

/** Active lends, earliest due first (no date last). */
export function sortLendsByDue<L extends LendLike>(lends: L[]): L[] {
  return [...lends].sort((a, b) =>
    (a.expectedPayoffDate || "9999").localeCompare(b.expectedPayoffDate || "9999"),
  );
}
