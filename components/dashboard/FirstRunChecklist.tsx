"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getDB } from "@/lib/db";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { Meter, type RowTone } from "@/components/kit";
import type { DashboardEmptySource } from "@/lib/utils/dashboard-empty";
import { readDraftPlan } from "@/lib/budget/quizDraft";
import { IOS_SETUP_HREF, useIosShortcut } from "@/lib/shortcut/useIosShortcut";

const DISMISS_KEY = "allocat-firstrun-dismissed";

export interface FirstRunItem {
  id: string;
  icon: SolarIconName;
  tone: RowTone;
  title: string;
  description: string;
  href: string;
  done: boolean;
  /** Highlight the primary first action (budget). */
  primary?: boolean;
}

export interface FirstRunState {
  /** Show the guide instead of the dashboard. */
  visible: boolean;
  items: FirstRunItem[];
  doneCount: number;
  dismiss: () => void;
}

/**
 * Owns the "Set up your money" guide's visibility + progress. Lives in a hook so
 * the dashboard page can render the guide in place of the dashboard (rather than
 * stacked above it) and flip to the dashboard the moment it's dismissed or every
 * step is done. Debt isn't in the dashboard payload, so its count is read from IDB.
 */
export function useFirstRun(
  data: DashboardEmptySource | null | undefined
): FirstRunState {
  const [dismissed, setDismissed] = useState(false);
  const [hasDebt, setHasDebt] = useState(false);
  const [draftPlanName, setDraftPlanName] = useState<string | null>(null);
  const iosShortcut = useIosShortcut();

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Read persisted state after mount so SSR and the first client render agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDismissed(window.localStorage.getItem(DISMISS_KEY) === "1");
    const draft = readDraftPlan();
    if (draft) setDraftPlanName(draft.planName);
  }, []);

  useEffect(() => {
    let active = true;
    getDB()
      .debts.count()
      .then((n) => {
        if (active) setHasDebt(n > 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const budgetDone =
    !!data?.budget &&
    (Number(data.budget.totalBudget) > 0 || (data.categories?.length ?? 0) > 0);
  const assetDone = (data?.netWorthHistory.length ?? 0) > 0;
  const goalDone = (data?.goals.length ?? 0) > 0;

  const hasUnfinishedDraft = !!draftPlanName && !budgetDone;

  const items: FirstRunItem[] = [
    {
      id: "budget",
      icon: "solar:wallet-bold",
      tone: "blue",
      title: hasUnfinishedDraft ? `Finish your ${draftPlanName}` : "Set up your budget",
      description: hasUnfinishedDraft
        ? "We already did the math - just confirm the amounts."
        : "Pick a template or add categories - your spending plan.",
      href: "/budget",
      done: budgetDone,
      primary: true,
    },
    {
      id: "asset",
      icon: "solar:safe-2-bold",
      tone: "green",
      title: "Add an asset",
      description: "Bank balance, cash, or investments you hold.",
      href: "/wealth?tab=net-worth",
      done: assetDone,
    },
    {
      id: "debt",
      icon: "solar:card-bold",
      tone: "orange",
      title: "Track a debt or a loan you gave",
      description: "Money you owe, or money someone owes you.",
      href: "/wealth?tab=debt",
      done: hasDebt,
    },
    {
      id: "goal",
      icon: "solar:flag-bold",
      tone: "pink",
      title: "Set a savings goal",
      description: "Something you're putting money aside for.",
      href: "/wealth?tab=goals",
      done: goalDone,
    },
    ...(iosShortcut.eligible
      ? [
          {
            id: "ios-shortcut",
            icon: "solar:smartphone-bold" as const,
            tone: "teal" as const,
            title: "Auto-log spends from bank SMS",
            description: "A one-time iPhone Shortcuts setup.",
            href: IOS_SETUP_HREF,
            done: iosShortcut.setUp,
          },
        ]
      : []),
  ];

  const doneCount = items.filter((i) => i.done).length;
  const allDone = doneCount === items.length;

  function dismiss() {
    if (typeof window !== "undefined")
      window.localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  }

  return { visible: !dismissed && !allDone, items, doneCount, dismiss };
}

/**
 * Presentational "Set up your money" card. Visibility/progress come from
 * useFirstRun() so the page decides whether to render it.
 */
export default function FirstRunChecklist({
  items,
  doneCount,
  onDismiss,
}: {
  items: FirstRunItem[];
  doneCount: number;
  onDismiss: () => void;
}) {
  const haptic = useHaptic();

  function handleDismiss() {
    haptic.light();
    onDismiss();
  }

  return (
    <section className="section">
      <div className="card">
        <div className="firstrun-head">
          <div>
            <h2 className="card-title">Set up your money</h2>
            <p className="card-text">A few quick steps to make AlloCat yours.</p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--sm icon-btn--plain"
            onClick={handleDismiss}
            aria-label="Dismiss setup guide"
          >
            <Icon name="solar:close-linear" />
          </button>
        </div>
        <div className="firstrun-progress">
          <Meter value={doneCount / items.length} label="Setup progress" />
          <span className="firstrun-count">
            {doneCount}/{items.length}
          </span>
        </div>
      </div>

      <ul className="list firstrun-list mt-3">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              onClick={() => haptic.selection()}
              className={`row row--wrap${item.done ? " is-done" : ""}`}
            >
              <span className={`row-icon tone-${item.done ? "gray" : item.tone}`}>
                <Icon name={item.icon} />
              </span>
              <span className="row-body">
                <span className={`row-title${item.primary && !item.done ? " row-title--strong" : ""}`}>
                  {item.title}
                </span>
                <span className="row-subtitle">{item.description}</span>
              </span>
              {item.done ? (
                <Icon name="solar:check-circle-bold" className="firstrun-check" label="Done" />
              ) : (
                <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
