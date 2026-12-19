"use client";

import type { ReactNode } from "react";
import { SantaHat } from "@/components/festive/SantaHat";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import type { PaceTone } from "@/lib/budget/pace";
import { fitFontSize } from "@/lib/utils/fitText";

const STATUS: Record<PaceTone, { label: string; chip: string }> = {
  good: { label: "On track", chip: "chip--positive" },
  fast: { label: "Spending fast", chip: "chip--warning" },
  over: { label: "Over budget", chip: "chip--danger" },
};

const ARC = "M 36.3 149.6 A 104 104 0 1 1 231.7 149.6";

export interface BudgetGaugeCardProps {
  total: number;
  spent: number;
  remaining: number;
  tone: PaceTone;
  /** "1 Dec – 31 Dec". */
  range: string;
  /** "12 days", "Last day", or "–" before the clock is known. */
  daysLeft: string;
  /** Tour anchors (Home only). */
  id?: string;
  progressId?: string;
  className?: string;
  ariaLabel?: string;
  /** Extra content under the totals (Home's "to sort" pill). */
  children?: ReactNode;
}

/** Home's budget gauge card (home.css): cycle range, arc gauge with what is
 *  left, spent and budget. Also the live preview in onboarding. */
export function BudgetGaugeCard({
  total,
  spent,
  remaining,
  tone,
  range,
  daysLeft,
  id,
  progressId,
  className,
  ariaLabel = "Budget this cycle",
  children,
}: BudgetGaugeCardProps) {
  const fmt = useFormatCurrency();
  const over = remaining < 0;
  const spentPct = total > 0 ? Math.min(100, Math.max(0, (spent / total) * 100)) : spent > 0 ? 100 : 0;
  const figure = fmt(Math.abs(remaining));

  return (
    <article
      id={id}
      className={`card paw-watermark home-budget is-${tone}${className ? ` ${className}` : ""}`}
      aria-label={ariaLabel}
    >
      <SantaHat className="home-hat" />
      <div className="home-budget-row">
        <div>
          <span className="home-budget-key">Monthly</span>
          <span className="home-budget-val">{range}</span>
        </div>
        <div className="home-budget-end">
          <span className="home-budget-key">Days left</span>
          <span className="home-budget-val">{daysLeft}</span>
        </div>
      </div>

      <div className="home-gauge" id={progressId}>
        <svg className="home-gauge-arc" viewBox="0 0 268 160" aria-hidden="true">
          <path className="home-gauge-track" d={ARC} pathLength="100" />
          <path
            className="home-gauge-fill"
            d={ARC}
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={Math.round((100 - spentPct) * 10) / 10}
          />
        </svg>
        <div className="home-gauge-centre">
          <span className="home-budget-key">{over ? "Over by" : "Left to spend"}</span>
          <p className="figure figure--md home-left" style={{ fontSize: fitFontSize(figure, 34, 18, 8) }}>
            {figure}
          </p>
          <span className={`chip ${STATUS[tone].chip} home-status`}>{STATUS[tone].label}</span>
        </div>
      </div>

      <div className="home-budget-row">
        <div>
          <span className="home-budget-key">Spent</span>
          <span className="home-budget-val">{fmt(spent)}</span>
        </div>
        <div className="home-budget-end">
          <span className="home-budget-key">Budget</span>
          <span className="home-budget-val">{fmt(total)}</span>
        </div>
      </div>

      {children}
    </article>
  );
}

/** "12 days" / "1 day" / "Last day". */
export function daysLeftText(n: number): string {
  if (n <= 0) return "Last day";
  return n === 1 ? "1 day" : `${n} days`;
}
