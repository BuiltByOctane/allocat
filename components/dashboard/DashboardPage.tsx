"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { Empty, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import QuickLogCard from "@/components/dashboard/QuickLogCard";
import { useProfile } from "@/lib/hooks/useProfile";
import { useIsFoundingMember } from "@/lib/hooks/useFoundingMember";
import { usePendingSms } from "@/lib/hooks/useSmsTransactions";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { FoundingBanner } from "@/components/founding/FoundingBanner";
import { BudgetCycleCard } from "@/components/budget/BudgetCycleCard";
import { WhatsNewCard } from "@/components/whats-new/WhatsNewCard";
import { WrappedBanner } from "@/components/wrapped/WrappedBanner";
import { IosShortcutPrompt } from "@/components/sms/IosShortcutPrompt";
import { CrownBadge } from "@/components/ui/CrownBadge";
import NotificationBell from "@/components/notifications/NotificationBell";
import { BudgetGaugeCard, daysLeftText } from "@/components/dashboard/BudgetGaugeCard";
import { daysElapsed, daysLeft, periodDays, toISODate } from "@/lib/budget/period";
import { shortDate } from "@/lib/budget/cycleText";
import { paceTone } from "@/lib/budget/pace";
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

/** "Hey {first name}," + bell (and the founding crown). */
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
  const pendingCount = pending?.length ?? 0;

  return (
    <>
      {tone === "fast" && (
        <p className="callout callout--warning home-pace-note" role="status">
          <Icon name="solar:danger-triangle-bold" />
          <span>You&apos;re spending faster than planned this cycle.</span>
        </p>
      )}
      <BudgetGaugeCard
        id="dashboard-budget-summary"
        progressId="dashboard-budget-progress"
        total={total}
        spent={spent}
        remaining={remaining}
        tone={tone}
        range={`${shortDate(period.start)} – ${shortDate(period.end)}`}
        daysLeft={cycle ? daysLeftText(cycle.left) : "–"}
      >
        {pendingCount > 0 && (
          <Link className="home-pending" href="/sms">
            <span className="home-pending-dot" aria-hidden />
            <span className="home-pending-text">
              {pendingCount} {pendingCount === 1 ? "spend" : "spends"} to sort
            </span>
            <Icon name="solar:alt-arrow-right-linear" />
          </Link>
        )}
      </BudgetGaugeCard>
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
