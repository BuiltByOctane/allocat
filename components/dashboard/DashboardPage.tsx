"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { Empty, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import QuickLogCard from "@/components/dashboard/QuickLogCard";
import { useProfile } from "@/lib/hooks/useProfile";
import { useIsFoundingMember } from "@/lib/hooks/useFoundingMember";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { usePendingSms } from "@/lib/hooks/useSmsTransactions";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { FoundingBanner } from "@/components/founding/FoundingBanner";
import { BudgetCycleCard } from "@/components/budget/BudgetCycleCard";
import { WhatsNewCard } from "@/components/whats-new/WhatsNewCard";
import { WrappedBanner } from "@/components/wrapped/WrappedBanner";
import { IosShortcutPrompt } from "@/components/sms/IosShortcutPrompt";
import { CrownBadge } from "@/components/ui/CrownBadge";
import NotificationBell from "@/components/notifications/NotificationBell";
import { SantaHat } from "@/components/festive/SantaHat";
import { daysElapsed, daysLeft, periodDays, toISODate } from "@/lib/budget/period";
import { shortDate } from "@/lib/budget/cycleText";
import { paceTone, type PaceTone } from "@/lib/budget/pace";
import { fitFontSize } from "@/lib/utils/fitText";
import type { DashboardCategory, DashboardItem } from "@/lib/hooks/useDashboard";

interface DashboardProps {
  data: {
    budget: { id: string; totalBudget: number; spent: number; remaining: number } | null;
    categories: DashboardCategory[];
    items: DashboardItem[];
    goals: { id: string; name: string; icon?: string | null; current_amount: number | string; target_amount: number | string }[];
    netWorthHistory: { net_worth: number | string; snapshot_date: string }[];
  };
}

// Today's date (ISO). Date-dependent + impure, so it lives in a module fn
// served through useSyncExternalStore (null on server/first paint) to avoid an
// SSR/client hydration mismatch.
let todayCache: string | null = null;
function getTodaySnapshot(): string {
  if (!todayCache) todayCache = toISODate(new Date());
  return todayCache;
}
const subscribeNoop = () => () => {};

const STATUS: Record<PaceTone, { label: string; chip: string }> = {
  good: { label: "On track", chip: "chip--positive" },
  fast: { label: "Spending fast", chip: "chip--warning" },
  over: { label: "Over budget", chip: "chip--danger" },
};

function daysLeftText(n: number): string {
  if (n <= 0) return "Last day";
  return n === 1 ? "1 day" : `${n} days`;
}

/** "Hey {first name}," + bell (and the founding crown). Shared with the first-run guide. */
export function HomeHead() {
  const { data: profile } = useProfile();
  const isFoundingMember = useIsFoundingMember();
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? "";
  return (
    <header className="page-head">
      <div className="page-head-text">
        <h1 className="page-title home-title">Hey {firstName || "there"},</h1>
      </div>
      <div className="page-head-actions">
        {isFoundingMember && <CrownBadge size={36} />}
        <NotificationBell />
      </div>
    </header>
  );
}

function BudgetCard({ budget }: { budget: NonNullable<DashboardProps["data"]["budget"]> }) {
  const fmt = useFormatCurrency();
  const { period } = useCurrentPeriod();
  const { data: pending } = usePendingSms();
  const today = useSyncExternalStore(subscribeNoop, getTodaySnapshot, () => null);

  const cycle = useMemo(
    () =>
      today
        ? { elapsed: daysElapsed(period, today) / periodDays(period), left: daysLeft(period, today) }
        : null,
    [today, period],
  );

  const { totalBudget: total, spent, remaining } = budget;
  // Before the clock hydrates, judge as if the cycle were over (good / over only).
  const tone = paceTone(spent, total, cycle?.elapsed ?? 1);
  const over = remaining < 0;
  const spentPct = total > 0 ? Math.min(100, Math.max(0, (spent / total) * 100)) : spent > 0 ? 100 : 0;
  const figure = fmt(Math.abs(remaining));
  const pendingCount = pending?.length ?? 0;

  return (
    <>
      {tone === "fast" && (
        <p className="callout callout--warning home-pace-note" role="status">
          <Icon name="solar:danger-triangle-bold" />
          <span>You&apos;re spending faster than planned this cycle.</span>
        </p>
      )}
      <article
        id="dashboard-budget-summary"
        className={`card paw-watermark home-budget is-${tone}`}
        aria-label="Budget this cycle"
      >
        <SantaHat className="home-hat" />
        <div className="home-budget-row">
          <div>
            <span className="home-budget-key">Monthly</span>
            <span className="home-budget-val">
              {shortDate(period.start)} – {shortDate(period.end)}
            </span>
          </div>
          <div className="home-budget-end">
            <span className="home-budget-key">Days left</span>
            <span className="home-budget-val">{cycle ? daysLeftText(cycle.left) : "–"}</span>
          </div>
        </div>

        <div className="home-gauge" id="dashboard-budget-progress">
          <svg className="home-gauge-arc" viewBox="0 0 268 160" aria-hidden="true">
            <path className="home-gauge-track" d="M 36.3 149.6 A 104 104 0 1 1 231.7 149.6" pathLength="100" />
            <path
              className="home-gauge-fill"
              d="M 36.3 149.6 A 104 104 0 1 1 231.7 149.6"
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

        {pendingCount > 0 && (
          <Link className="home-pending" href="/sms">
            <span className="home-pending-dot" aria-hidden />
            <span className="home-pending-text">
              {pendingCount} {pendingCount === 1 ? "spend" : "spends"} to sort
            </span>
            <Icon name="solar:alt-arrow-right-linear" />
          </Link>
        )}
      </article>
    </>
  );
}

export default function DashboardPage({ data }: DashboardProps) {
  const canLogSpend = !!data.budget && data.categories.length > 0;

  return (
    <Page tabbed className="home">
      <HomeHead />

      <section className="section home-hero">
        {data.budget ? (
          <BudgetCard budget={data.budget} />
        ) : (
          <div id="dashboard-budget-summary">
            <Empty
              icon="solar:wallet-bold"
              title="No budget yet"
              text="Plan this cycle's spending to see what's left at a glance."
              action={{ label: "Set up budget", href: "/budget" }}
            />
          </div>
        )}
      </section>

      {canLogSpend && (
        <section className="section home-log">
          <QuickLogCard
            categories={data.categories}
            items={data.items}
            budgetLeft={data.budget?.remaining ?? null}
          />
        </section>
      )}

      <section className="section home-extras">
        <IosShortcutPrompt />
        <WhatsNewCard />
        <BudgetCycleCard />
        <FoundingBanner />
        <WrappedBanner />
      </section>
    </Page>
  );
}
