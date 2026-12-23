"use client";

import { useEffect, useMemo, useState } from "react";
import { useAllTransactions } from "@/lib/hooks/useSmsTransactions";
import { usePeriodNavigator } from "@/lib/hooks/useCurrentPeriod";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { toISODate, type PeriodRange } from "@/lib/budget/period";
import { cycleTiming, spendSeries, sumInRange, type DatedSpend } from "@/lib/budget/spendSeries";
import { fitFontSize } from "@/lib/utils/fitText";
import { SpendChart } from "./SpendChart";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
};

/**
 * Budget tab hero (allocat-design budget.html): what was spent this cycle, the
 * change against the previous cycle, and the cumulative spending chart against
 * the budget. A future cycle shows its planned budget and when it starts.
 */
export function BudgetHero({
  month,
  year,
  spent,
  budget,
}: {
  month: number;
  year: number;
  /** The budget's own spent total (sum of items' actual). */
  spent: number;
  budget: number;
}) {
  const fmt = useFormatCurrency();
  const nav = usePeriodNavigator();
  const { data: rows } = useAllTransactions();
  const [ranges, setRanges] = useState<{ key: string; viewed: PeriodRange; prev: PeriodRange & { month: number } } | null>(null);
  const key = `${year}-${month}`;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const viewed = await nav.rangeFor({ month, year });
      const prev = await nav.step(viewed, -1);
      if (!cancelled) setRanges({ key, viewed, prev });
    })();
    return () => {
      cancelled = true;
    };
  }, [nav, month, year, key]);

  const txns = useMemo<DatedSpend[]>(
    () =>
      (rows ?? []).map((r) => ({
        date: toISODate(new Date(r.occurred_at ?? r.created_at)),
        amount: Number(r.amount) || 0,
      })),
    [rows],
  );

  const today = toISODate(new Date());
  const r = ranges?.key === key ? ranges : null;
  const timing = r ? cycleTiming(r.viewed, today) : "current";
  const name = MONTHS[month - 1];

  if (timing === "future" && r) {
    const days = Math.round((Date.parse(r.viewed.start) - Date.parse(today)) / 86_400_000);
    const figure = budget > 0 ? fmt(budget) : "Not planned";
    return (
      <section className="budget-hero" aria-label={`${name} budget`}>
        <p className="budget-hero-label">{name} budget</p>
        <p className={`budget-hero-figure${budget > 0 ? "" : " is-muted"}`} style={{ fontSize: fitFontSize(figure, 48, 30, 9) }}>
          {figure}
        </p>
        <p className="budget-hero-trend">
          Starts {shortDate(r.viewed.start)} · in {days} {days === 1 ? "day" : "days"}
        </p>
      </section>
    );
  }

  const series = r ? spendSeries({ range: r.viewed, today, txns, spent }) : null;
  const prevSpent = r ? sumInRange(txns, r.prev) : 0;
  const diff = spent - prevSpent;
  const spentText = fmt(spent);

  return (
    <section className="budget-hero" aria-label="Spending this cycle">
      <p className="budget-hero-label">{timing === "past" ? `Spent in ${name}` : "Spent this month"}</p>
      <p className="budget-hero-figure" style={{ fontSize: fitFontSize(spentText, 48, 30, 9) }}>
        {spentText}
      </p>
      <p className="budget-hero-trend">
        {r && prevSpent > 0 ? `${diff >= 0 ? "↑" : "↓"} ${fmt(Math.abs(diff))} vs ${MONTHS[r.prev.month - 1]}` : " "}
      </p>
      {series && r && (
        <SpendChart
          totals={series.totals}
          days={series.days}
          budget={budget}
          current={timing === "current"}
          budgetLabel={`${fmt(budget)} budget`}
          ticks={{ start: shortDate(r.viewed.start), end: shortDate(r.viewed.end) }}
        />
      )}
    </section>
  );
}
