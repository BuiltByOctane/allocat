/** Raw jsonb returned by the `wrapped_2026_stats()` Postgres function. */
export interface WrappedStatsRaw {
  cycles_total?: number | string | null;
  cycles_on_plan?: number | string | null;
  best_run_start?: string | null;
  best_run_end?: string | null;
  best_run_len?: number | string | null;
  planned_total?: number | string | null;
  category_count?: number | string | null;
  top_categories?: { name: string; planned: number | string }[] | null;
  sms_logged?: number | string | null;
  spends_tracked?: number | string | null;
  debt_paid_2026?: number | string | null;
  debt_owed_base?: number | string | null;
  goals_reached?: number | string | null;
  nw_base?: number | string | null;
  nw_last?: number | string | null;
  nw_span_days?: number | string | null;
  joined_at?: string | null;
  currency?: string | null;
}

export interface WrappedStats {
  cyclesTotal: number;
  cyclesOnPlan: number;
  bestRun: { start: string; end: string; len: number } | null;
  plannedTotal: number;
  categoryCount: number;
  topCategories: { name: string; planned: number }[];
  smsLogged: number;
  spendsTracked: number;
  /** 2026 payments ÷ owed when tracking started, 0..100; null = no debt. */
  debtClearedPct: number | null;
  goalsReached: number;
  /** % change after the setup ramp; null = not enough history. */
  netWorthChangePct: number | null;
  joinedAt: string;
  currency: string;
}
