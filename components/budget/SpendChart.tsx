"use client";

import { useEffect, useId, useRef, useState } from "react";
import { smoothPath } from "@/lib/budget/spendSeries";

const HEIGHT = 140;
const PAD_X = 16;
const TOP = 24;
const BOTTOM = 6;

/**
 * Budget tab spending chart (allocat-design budget.html): cumulative spend line
 * with a fading fill, today's dot, a dotted projection to the cycle's end and a
 * dashed budget line. `totals` = running spend per day up to today (or the whole
 * cycle when past); `days` = days in the cycle.
 */
export function SpendChart({
  totals,
  days,
  budget,
  current,
  budgetLabel,
  ticks,
}: {
  totals: number[];
  days: number;
  budget: number;
  current: boolean;
  budgetLabel: string;
  /** Axis labels: start, end (and "Today" is added in a current cycle). */
  ticks: { start: string; end: string };
}) {
  const id = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement | null>(null);
  const [width, setWidth] = useState(358);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(120, Math.round(el.getBoundingClientRect().width) || 358));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (totals.length === 0) return null;

  const spent = totals[totals.length - 1];
  const lastDay = totals.length;
  const projected = current ? Math.round((spent / lastDay) * days) : spent;
  const max = Math.max(budget, projected, spent, 1);
  const x = (day: number) => PAD_X + (days > 1 ? (day - 1) / (days - 1) : 0) * (width - PAD_X * 2);
  const y = (amount: number) => HEIGHT - BOTTOM - (amount / max) * (HEIGHT - TOP - BOTTOM);
  const points = totals.map((amount, i) => [x(i + 1), y(amount)] as [number, number]);
  const line = smoothPath(points);
  const [lastX, lastY] = points[points.length - 1];
  const limitY = y(budget);

  const labels: { text: string; at: number; align: "start" | "middle" | "end" }[] = [
    { text: ticks.start, at: x(1), align: "start" },
  ];
  // Skip "Today" when it would sit on top of an edge label.
  if (current && lastX - x(1) > 44 && x(days) - lastX > 44) labels.push({ text: "Today", at: lastX, align: "middle" });
  labels.push({ text: ticks.end, at: x(days), align: "end" });

  return (
    <>
      <svg
        ref={ref}
        className="budget-chart"
        viewBox={`0 0 ${width} ${HEIGHT}`}
        aria-hidden
      >
        <defs>
          <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.32" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-edge`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={lastX.toFixed(1)} y2="0">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.8" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={`${id}-mask`} maskUnits="userSpaceOnUse">
            <rect x="0" y="0" width={width} height={HEIGHT} fill={`url(#${id}-edge)`} />
          </mask>
          <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.45" />
            <stop offset="1" stopColor="currentColor" stopOpacity="1" />
          </linearGradient>
        </defs>
        {budget > 0 && (
          <>
            <line className="budget-chart-limit" x1={PAD_X} x2={width - PAD_X} y1={limitY} y2={limitY} />
            <text className="budget-chart-limit-label" x={width - PAD_X} y={limitY - 7}>
              {budgetLabel}
            </text>
          </>
        )}
        <path
          className="budget-chart-area"
          style={{ fill: `url(#${id}-fade)` }}
          mask={`url(#${id}-mask)`}
          d={`${line} L ${lastX.toFixed(1)} ${HEIGHT} L ${PAD_X} ${HEIGHT} Z`}
        />
        {current && lastDay < days && (
          <path
            className="budget-chart-ahead"
            d={`M ${lastX.toFixed(1)} ${lastY.toFixed(1)} L ${x(days).toFixed(1)} ${y(projected).toFixed(1)}`}
          />
        )}
        <path className="budget-chart-line" style={{ stroke: `url(#${id}-stroke)` }} d={line} />
        <circle className="budget-chart-halo" cx={lastX} cy={lastY} r={10} />
        <circle className="budget-chart-dot" cx={lastX} cy={lastY} r={4.5} />
      </svg>
      <div className="budget-chart-axis" aria-hidden>
        {labels.map((l) => (
          <span key={l.text} className={`budget-chart-tick is-${l.align}`} style={{ left: `${(l.at / width) * 100}%` }}>
            {l.text}
          </span>
        ))}
      </div>
    </>
  );
}
