"use client";

import { useId, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Empty } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { HeroFigure } from "@/components/wealth/parts";
import { useWealthAdd } from "@/components/wealth/WealthAdd";
import { AddAssetSheet } from "./AddAssetSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { resolveColor } from "@/lib/theme/dataViz";
import { buildHoldings, sharePercent, trendPath } from "@/lib/wealth/wealth";

interface Asset {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  category_id: string | null;
  category_name: string;
  category_icon: string;
  value: number;
  invested_amount?: number;
  is_goal?: boolean;
  target_amount?: number | null;
  achieved_at?: string | null;
}

interface NetWorthData {
  assets: Asset[];
  totalLiabilities: number;
  netWorthHistory?: { net_worth: number | string; snapshot_date: string }[];
}

/** Hero trend line: thin stroke, soft fill, no grid (allocat-design insights.css). */
function Trend({ values, label }: { values: number[]; label: string }) {
  const gradientId = `trend-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const path = trendPath(values);
  if (!path) return null;
  return (
    <svg className="trend" viewBox="0 0 358 76" role="img" aria-label={label}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop className="trend-fill-top" offset="0" />
          <stop className="trend-fill-bottom" offset="1" />
        </linearGradient>
      </defs>
      <path d={path.area} fill={`url(#${gradientId})`} />
      <path className="trend-line" d={path.line} />
      <circle className="trend-dot" cx={path.end.x} cy={path.end.y} r="4.5" />
    </svg>
  );
}

/** Wealth → Net worth panel (allocat-design insights.html #net-worth-panel). */
export default function NetWorthPage({ data }: { data: NetWorthData }) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const [addOpen, setAddOpen] = useState(false);

  const openAdd = () => {
    haptic.light();
    setAddOpen(true);
  };
  useWealthAdd("Add asset", openAdd);

  const assets = data.assets;
  const { rows, total: totalAssets } = buildHoldings(assets);
  const netWorth = totalAssets - data.totalLiabilities;
  const history = (data.netWorthHistory ?? []).map((h) => Number(h.net_worth));
  const change = history.length > 1 ? history[history.length - 1] - history[history.length - 2] : 0;
  const trendLabel =
    history.length > 1
      ? `Net worth over the last ${history.length} months, from ${fmt(history[0])} to ${fmt(history[history.length - 1])}`
      : "";

  if (assets.length === 0) {
    return (
      <>
        <Empty
          icon="solar:safe-square-bold"
          title="Track your net worth"
          text="Add what you own (bank balance, cash, investments, gold, a vehicle) to see your net worth grow over time."
          action={{ label: "Add an asset", onClick: openAdd }}
        />
        <AddAssetSheet open={addOpen} onClose={() => setAddOpen(false)} />
      </>
    );
  }

  return (
    <>
      <div className="card card--hero paw-watermark" role="group" aria-label="Total net worth" id="net-worth-hero">
        <div className="card-head">
          <span className="card-label">Total net worth</span>
          {Math.abs(change) >= 0.5 && (
            <span className={`chip ${change > 0 ? "chip--positive" : "chip--danger"}`}>
              <Icon name={change > 0 ? "solar:arrow-right-up-linear" : "solar:arrow-right-down-linear"} />
              {fmt(Math.abs(change))} this month
            </span>
          )}
        </div>
        <HeroFigure text={fmt(netWorth)} className={netWorth < 0 ? "text-danger" : undefined} />
        <div id="net-worth-chart-section">
          <Trend values={history} label={trendLabel} />
        </div>
      </div>

      <ul className="stat-tiles" id="net-worth-distribution-section">
        <li className="stat-tile">
          <span className="chip chip--positive">Growing</span>
          <span className="stat-label">Assets</span>
          <strong className="stat-value">{fmt(totalAssets)}</strong>
        </li>
        <li className="stat-tile">
          <span className="chip chip--danger">Owed</span>
          <span className="stat-label">Liabilities</span>
          <strong className="stat-value">{fmt(data.totalLiabilities)}</strong>
        </li>
      </ul>

      <section className="section" id="net-worth-assets-section">
        <div className="section-head section-head--caption">
          <h2 className="section-caption">Holdings</h2>
          <span className="section-meta">
            {rows.length} {rows.length === 1 ? "holding" : "holdings"}
          </span>
        </div>
        <ul className="list">
          {rows.map((row) => {
            const pct = sharePercent(row.share);
            if (row.kind === "goals") {
              return (
                <li key="goals">
                  <Link className="row row--progress" href="/wealth?tab=goals" scroll={false}>
                    <span className="row-icon row-icon--tint" style={{ "--row-color": "var(--warning)" } as CSSProperties}>
                      <Icon name="solar:target-bold" />
                    </span>
                    <span className="row-body" style={{ "--brand": "var(--warning)" } as CSSProperties}>
                      <span className="row-line">
                        <span className="row-title">Goals</span>
                        <span className="row-amount">{fmt(row.value)}</span>
                      </span>
                      <span
                        className="meter"
                        role="meter"
                        aria-label="Goals share of assets"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                      >
                        <span style={{ width: `${row.share * 100}%` }} />
                      </span>
                      <span className="row-subtitle">
                        {row.count} active {row.count === 1 ? "goal" : "goals"} · {pct}% of assets
                      </span>
                    </span>
                    <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                  </Link>
                </li>
              );
            }
            const a = row.asset;
            const color = resolveColor(a);
            const glyph = a.icon ?? a.category_icon;
            return (
              <li key={a.id} style={{ "--brand": color, "--row-color": color } as CSSProperties}>
                <Link className="row row--progress" href={`/wealth/asset/${a.id}`}>
                  <span className="row-icon row-icon--tint">
                    {glyph ? <span className="wealth-emoji">{glyph}</span> : <Icon name="solar:safe-square-bold" />}
                  </span>
                  <span className="row-body">
                    <span className="row-line">
                      <span className="row-title">{a.name}</span>
                      <span className="row-amount">{fmt(a.value)}</span>
                    </span>
                    <span
                      className="meter"
                      role="meter"
                      aria-label={`${a.name} share of assets`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                    >
                      <span style={{ width: `${row.share * 100}%` }} />
                    </span>
                    <span className="row-subtitle">
                      {a.category_name} · {pct}% of assets
                    </span>
                  </span>
                  <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <AddAssetSheet open={addOpen} onClose={() => setAddOpen(false)} />
    </>
  );
}
