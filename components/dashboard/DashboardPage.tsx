"use client";

import { useMemo, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { TrendingUp } from "lucide-react";
import ManualSpendButton from "@/components/dashboard/ManualSpendButton";
import TopSpendingGlimpse from "@/components/dashboard/TopSpendingGlimpse";
import { CurrencyText } from "@/components/ui/CurrencyText";
import { StatCard } from "@/components/ui/StatCard";
import { Chip } from "@/components/ui/Chip";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useProfile } from "@/lib/hooks/useProfile";
import { useIsFoundingMember } from "@/lib/hooks/useFoundingMember";
import { FoundingBanner } from "@/components/founding/FoundingBanner";
import { BudgetCycleCard } from "@/components/budget/BudgetCycleCard";
import { WhatsNewCard } from "@/components/whats-new/WhatsNewCard";
import { WrappedBanner } from "@/components/wrapped/WrappedBanner";
import { IosShortcutPrompt } from "@/components/sms/IosShortcutPrompt";
import { CrownBadge } from "@/components/ui/CrownBadge";
import NotificationBell from "@/components/notifications/NotificationBell";
import { Snowfall } from "@/components/festive/Snowfall";
import { SantaHat } from "@/components/festive/SantaHat";
import { FestiveCardArt, FestiveCardShade } from "@/components/festive/FestiveCardArt";
import { useFestive } from "@/lib/hooks/useFestive";
import { festiveSubline } from "@/lib/festive/season";
import { FESTIVE_GOLD } from "@/lib/festive/colors";

/** Festive card chips: solid cream with emerald text (overrides the tone colors). */
const FESTIVE_CHIP = "bg-[#fbf3df]! text-[#0b3a22]! border-0";
import { getTimeGreeting } from "@/lib/utils/greeting";
import { projectMonthSpend } from "@/lib/sms/insightStats";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { daysElapsed, daysLeft, periodDays, toISODate } from "@/lib/budget/period";
import { budgetMeter } from "@/lib/budget/meter";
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

// Greeting depends on the live clock. Computed once and cached so it can serve
// as a stable useSyncExternalStore snapshot, and kept in a module fn (not a
// component/hook) so the impure Date call doesn't trip the react-hooks purity
// rule. The witty subline was dropped in favor of a static one.
let greetingCache: string | null = null;
function getGreetingSnapshot(): string {
  if (!greetingCache) {
    greetingCache = getTimeGreeting(new Date().getHours());
  }
  return greetingCache;
}
const subscribeNoop = () => () => {};

// Today's date (ISO). Date-dependent + impure, so it lives in a module fn
// served through useSyncExternalStore (null on server/first paint) to avoid an
// SSR/client hydration mismatch. The day math is derived from the current
// budget cycle (useCurrentPeriod) inside the component.
interface PeriodSnapshot {
  daysElapsed: number;
  daysInPeriod: number;
  daysLeft: number;
}
let todayCache: string | null = null;
function getTodaySnapshot(): string {
  if (!todayCache) todayCache = toISODate(new Date());
  return todayCache;
}

function daysLeftLabel(daysLeft: number): string {
  if (daysLeft <= 0) return "Last day";
  if (daysLeft === 1) return "1 day left";
  return `${daysLeft} days left`;
}

export default function DashboardPage({ data }: DashboardProps) {
  const haptic = useHaptic();
  const { data: profile } = useProfile();
  const isFoundingMember = useIsFoundingMember();
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? "";
  const festive = useFestive();
  const subline = festiveSubline(festive.day) ?? "Here's your money at a glance";

  // Server (and first client render) get null to match SSR markup; after
  // hydration useSyncExternalStore re-renders with the cached values. No
  // synchronous setState-in-effect, so React 19's cascading-render warning
  // never fires.
  const greeting = useSyncExternalStore(subscribeNoop, getGreetingSnapshot, () => null);
  const today = useSyncExternalStore(subscribeNoop, getTodaySnapshot, () => null);
  const { period } = useCurrentPeriod();
  const month = useMemo<PeriodSnapshot | null>(
    () =>
      today
        ? {
            daysElapsed: daysElapsed(period, today),
            daysInPeriod: periodDays(period),
            daysLeft: daysLeft(period, today),
          }
        : null,
    [today, period],
  );

  const currentNetWorth =
    data.netWorthHistory.length > 0
      ? Number(data.netWorthHistory[data.netWorthHistory.length - 1].net_worth)
      : 0;

  let netWorthChange = 0;
  if (data.netWorthHistory.length > 1) {
    const previous = Number(data.netWorthHistory[data.netWorthHistory.length - 2].net_worth);
    if (previous > 0) {
      netWorthChange = Math.round(((currentNetWorth - previous) / previous) * 100);
    }
  }

  const budgetLeft = data.budget ? budgetMeter(data.budget.spent, data.budget.totalBudget) : null;
  const overBudget = !!budgetLeft?.over;

  // Forward-looking pace: linear month-end projection from spend-so-far vs the
  // total budget. null until the clock snapshot hydrates (and only meaningful
  // once there's a budget with a positive total and some spend to project).
  let projected: number | null = null;
  let offPace = false;
  if (month && data.budget && data.budget.totalBudget > 0 && data.budget.spent > 0) {
    projected = projectMonthSpend(data.budget.spent, month.daysElapsed, month.daysInPeriod);
    offPace = !overBudget && projected > data.budget.totalBudget;
  }
  const paceOverBy = projected !== null && data.budget ? projected - data.budget.totalBudget : 0;

  const statusChip = overBudget
    ? { tone: "neg" as const, label: "Over budget" }
    : offPace
      ? { tone: "neutral" as const, label: "Off pace" }
      : { tone: "good" as const, label: "On track" };

  const canLogSpend = !!data.budget && data.categories.length > 0;
  const festiveCard = festive.on && !overBudget;

  const topGoal = data.goals[0];
  const topGoalPct = topGoal
    ? Math.min(100, Math.round((Number(topGoal.current_amount) / (Number(topGoal.target_amount) || 1)) * 100))
    : 0;

  return (
    <div className="px-4 pt-3 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between px-1 pt-1">
        <div>
          <h1 className="font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-foreground">
            {greeting
              ? `${greeting}${firstName ? `, ${firstName}` : ""}`
              : firstName
                ? `Hi, ${firstName}`
                : "Dashboard"}
          </h1>
          <p className="text-[11px] font-medium text-muted-foreground mt-1">{subline}</p>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <Link
            href="/profile"
            aria-label="Profile"
            className="relative flex size-[38px] items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
          >
            <SantaHat className="-top-[15px] -right-[10px] rotate-[22deg]" />
            <span className="material-symbols-outlined text-[18px]">person</span>
          </Link>
        </div>
      </div>

      <IosShortcutPrompt />

      {/* Budget hero (lime) */}
      <div id="dashboard-budget-summary">
        {data.budget ? (
          <div
            className={`relative overflow-hidden rounded-card p-[18px] text-[var(--accent-ink)] ${
              festiveCard ? "festive-card isolate" : "bg-accent wordmark-watermark"
            }`}
            // Overspent: the whole card goes red; re-pointing --accent-ink recolors every child.
            // Festive (decorations on, on track): pine-green card with cream ink.
            style={
              overBudget
                ? ({ background: "var(--neg)", "--accent-ink": "#fff" } as CSSProperties)
                : festiveCard
                  ? ({ "--accent-ink": "#fbf3df" } as CSSProperties)
                  : undefined
            }
          >
            <Snowfall />
            {/* Wreath flush right (its cut edge hides at the card edge), ring tucked
                under the top edge, bow between the figures and the button. The
                "of total" moves left (below) so the right column stays clear. */}
            {festiveCard && (
              <>
                <FestiveCardArt kind="wreath" className="-right-[2px] -top-[24px] h-[196px]" />
                <FestiveCardShade />
              </>
            )}
            <div className="flex items-start justify-between">
              <span className="text-[11.5px] font-semibold">
                {overBudget ? "Over budget · this month" : "Left to spend · this month"}
              </span>
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  {month !== null && (
                    <Chip tone="neutral" className={festiveCard ? FESTIVE_CHIP : "bg-white/40 border-0"}>
                      {daysLeftLabel(month.daysLeft)}
                    </Chip>
                  )}
                  <Chip tone={statusChip.tone} className={festiveCard ? FESTIVE_CHIP : "bg-white/60 border-0"}>
                    {statusChip.label}
                  </Chip>
                </div>
                {isFoundingMember && <CrownBadge size={60} className="absolute top-9" />}
              </div>
            </div>
            <div className="figure text-[44px] leading-[0.92] my-2.5" style={{ color: "var(--accent-ink)" }}>
              <CurrencyText value={Math.abs(data.budget.remaining)} />
            </div>
            <div
              id="dashboard-budget-progress"
              className="h-[7px] rounded-full overflow-hidden"
              style={{ background: "color-mix(in srgb, var(--accent-ink) 18%, transparent)" }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${budgetLeft?.leftPct ?? 0}%`,
                  background: budgetLeft?.low ? "var(--warn)" : festiveCard ? FESTIVE_GOLD : "var(--accent-ink)",
                }}
              />
            </div>
            {festiveCard ? (
              <div className="mt-2 text-[11px] font-semibold">
                <CurrencyText value={data.budget.spent} /> spent of <CurrencyText value={data.budget.totalBudget} />
              </div>
            ) : (
              <div className="flex justify-between mt-2 text-[11px] font-semibold">
                <span><CurrencyText value={data.budget.spent} /> spent</span>
                <span>of <CurrencyText value={data.budget.totalBudget} /></span>
              </div>
            )}
            {/* Pace: projected month-end spend at the current daily rate. */}
            {projected !== null && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold opacity-90">
                <span className="material-symbols-outlined text-[14px] leading-none">
                  {offPace || overBudget ? "trending_up" : "check_circle"}
                </span>
                {overBudget ? (
                  <span>Already over — ease up to recover</span>
                ) : offPace ? (
                  <span>
                    On pace for <CurrencyText value={projected} /> · <CurrencyText value={paceOverBy} /> over
                  </span>
                ) : (
                  <span>
                    On pace for <CurrencyText value={projected} /> by month-end
                  </span>
                )}
              </div>
            )}
            {/* Secondary when the Log-a-spend CTA sits below, so only one black button competes. */}
            <Link
              href="/budget"
              onClick={() => haptic.light()}
              className={`mt-3.5 flex h-[46px] items-center justify-center gap-2 rounded-pill text-sm font-bold active:scale-[0.98] transition-transform ${
                festiveCard
                  ? "bg-white/12 text-[var(--accent-ink)] ring-1 ring-inset ring-white/20"
                  : canLogSpend
                  ? "bg-white/45 text-[var(--accent-ink)]"
                  : "bg-[var(--pill)] text-[var(--pill-foreground)]"
              }`}
            >
              Manage budget
            </Link>
          </div>
        ) : (
          <Link
            href="/budget"
            onClick={() => haptic.light()}
            className="block rounded-card bg-accent wordmark-watermark p-[18px] text-[var(--accent-ink)]"
          >
            <div className="text-[11.5px] font-semibold">Budget</div>
            <div className="font-display text-[22px] font-bold mt-1" style={{ color: "var(--accent-ink)" }}>
              Set up your budget
            </div>
            <div className="text-[12px] font-medium mt-1 opacity-80">
              Create a monthly allocation to start tracking. →
            </div>
          </Link>
        )}
      </div>

      {/* Top spending — compact strip of the biggest item spends this month */}
      {data.budget && <TopSpendingGlimpse items={data.items} />}

      {/* Stat pair: Net worth + Goals */}
      <div className="flex gap-3">
        <Link href="/net-worth" className="flex-1" id="dashboard-net-worth-section">
          <StatCard
            icon={<TrendingUp size={16} strokeWidth={2} />}
            chip={
              <Chip tone="onDark">
                {netWorthChange >= 0 ? "▲" : "▼"} {Math.abs(netWorthChange)}%
              </Chip>
            }
            label="Net worth"
            value={<CurrencyText value={currentNetWorth} />}
            className="h-full"
          />
        </Link>

        <Link href="/goals" className="flex-1" id="dashboard-goals-card" onClick={() => haptic.light()}>
          <StatCard
            icon={<span className="text-[16px] leading-none">{topGoal?.icon || "🎯"}</span>}
            chip={<Chip tone="good">{data.goals.length} active</Chip>}
            label="Goals"
            value={
              topGoal ? (
                <span className="text-[14px] font-bold leading-tight line-clamp-1">{topGoal.name}</span>
              ) : (
                <span className="text-[14px] font-bold">None yet</span>
              )
            }
            footer={
              topGoal ? (
                <>
                  <div className="h-1.5 rounded-full bg-[var(--progress-empty)] overflow-hidden mt-2">
                    <div className="h-full rounded-full bg-accent-strong" style={{ width: `${topGoalPct}%` }} />
                  </div>
                  <div className="text-[10px] font-semibold text-muted-foreground mt-1.5 tabular-nums">
                    <CurrencyText value={Number(topGoal.current_amount)} /> of{" "}
                    <CurrencyText value={Number(topGoal.target_amount)} />
                  </div>
                </>
              ) : (
                <div className="text-[10px] font-semibold text-muted-foreground mt-1.5">Tap to add a goal</div>
              )
            }
            className="h-full"
          />
        </Link>
      </div>

      {/* Manual spend — the page's primary action, kept low for one-handed reach */}
      {canLogSpend && <ManualSpendButton />}

      <WhatsNewCard />
      <BudgetCycleCard />
      <FoundingBanner />
      <WrappedBanner />
    </div>
  );
}
