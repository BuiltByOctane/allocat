import type { WrappedStats, WrappedStatsRaw } from "@/lib/wrapped/types";

/** Seconds a person would spend typing one spend by hand (spec: ≈105 s). */
export const MINUTES_PER_AUTO_LOG = 1.75;
/** Net-worth change needs at least this much history after the setup ramp. */
const MIN_NW_SPAN_DAYS = 60;

function num(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = num(v);
  return Number.isFinite(n) ? n : null;
}

export function parseStats(raw: unknown): WrappedStats {
  const r: WrappedStatsRaw = raw && typeof raw === "object" ? (raw as WrappedStatsRaw) : {};

  const runLen = num(r.best_run_len);
  const bestRun =
    runLen > 0 && r.best_run_start && r.best_run_end
      ? { start: r.best_run_start, end: r.best_run_end, len: runLen }
      : null;

  const owed = num(r.debt_owed_base);
  const debtClearedPct =
    owed > 0 ? Math.min(100, Math.max(0, Math.round((num(r.debt_paid_2026) / owed) * 100))) : null;

  const nwBase = numOrNull(r.nw_base);
  const nwLast = numOrNull(r.nw_last);
  const span = num(r.nw_span_days);
  const netWorthChangePct =
    nwBase !== null && nwLast !== null && nwBase > 0 && span >= MIN_NW_SPAN_DAYS
      ? Math.round(((nwLast - nwBase) / nwBase) * 100)
      : null;

  return {
    cyclesTotal: num(r.cycles_total),
    cyclesOnPlan: num(r.cycles_on_plan),
    bestRun,
    plannedTotal: num(r.planned_total),
    categoryCount: num(r.category_count),
    topCategories: Array.isArray(r.top_categories)
      ? r.top_categories.map((c) => ({ name: String(c.name), planned: num(c.planned) }))
      : [],
    smsLogged: num(r.sms_logged),
    spendsTracked: num(r.spends_tracked),
    debtClearedPct,
    goalsReached: num(r.goals_reached),
    netWorthChangePct,
    joinedAt: r.joined_at ?? "",
    currency: r.currency || "INR",
  };
}

/** "≈35 min", "≈1 hr", "≈1.5 hrs", "≈6 hrs" — null when nothing was auto-logged. */
export function formatTimeSaved(smsLogged: number): string | null {
  if (smsLogged <= 0) return null;
  const minutes = smsLogged * MINUTES_PER_AUTO_LOG;
  // Round first so 59.5 min reads "≈1 hr", never "≈60 min".
  if (Math.round(minutes) < 60) return `≈${Math.round(minutes)} min`;
  const hours = minutes / 60;
  const shown = hours < 10 ? Math.round(hours * 2) / 2 : Math.round(hours);
  if (shown === 1) return "≈1 hr";
  return `≈${Number.isInteger(shown) ? shown : shown.toFixed(1)} hrs`;
}

/** "38%", or signed "+21%" / "−8%" (true minus sign). */
export function formatPct(n: number, signed = false): string {
  const v = Math.round(n);
  if (!signed) return `${v}%`;
  if (v > 0) return `+${v}%`;
  if (v < 0) return `−${Math.abs(v)}%`;
  return "0%";
}
