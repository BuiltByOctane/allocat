"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { OnboardingDeck, type DeckSlide } from "./OnboardingDeck";
import { PREVIOUS, STEP_CATEGORY, useOnboarding, type OnboardingStep } from "./useOnboarding";
import { WelcomeStep } from "./steps/WelcomeStep";
import { AmountStep } from "./steps/AmountStep";
import { PaydayStep } from "./steps/PaydayStep";
import { PlanStep } from "./steps/PlanStep";
import { CategoryStep } from "./steps/CategoryStep";
import { OtherStep } from "./steps/OtherStep";
import { SmsStep } from "./steps/SmsStep";
import { KeyboardInset } from "@/components/pwa/KeyboardInset";
import { SmsReader } from "@/lib/native/SmsReader";
import { useSheetBackClose } from "@/lib/native/sheetRegistry";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { track } from "@/lib/analytics/client";
import { toServerCategories } from "@/lib/budget/starterPlan";
import { SPLIT_CATEGORIES, draftToPlan } from "@/lib/budget/planDraft";
import type { FixedCategoryName } from "@/lib/budget/fixedCategories";
import { labelForDate, toISODate } from "@/lib/budget/period";
import { getBudgetForPeriod, setupBudgetPlan } from "@/lib/actions/budget";
import { setBudgetStartDay } from "@/lib/actions/budget-cycle";
import { markUserAsOnboarded } from "@/lib/actions/profile";
import { getDashboardData } from "@/lib/actions/dashboard";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { hydrateAllTables } from "@/lib/db/hydrate";
import { prefetchAllQueries } from "@/lib/db/prefetch";

const ORDER: OnboardingStep[] = ["welcome", "amount", "payday", "plan", "needs", "wants", "savings", "other", "sms"];
/** Steps under the progress track (amount → other). */
const PROGRESS: OnboardingStep[] = ["amount", "payday", "plan", "needs", "wants", "savings", "other"];
/** The per-category steps, in order (Other last). */
const CATEGORY_STEPS: OnboardingStep[] = ["needs", "wants", "savings", "other"];

function isAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

/**
 * Post-signup onboarding: welcome → monthly amount → payday → the
 * Needs/Wants/Savings split → one screen per category (Needs → Wants →
 * Savings: starter items to edit, remove or add to) → an optional Other →
 * (Android app only) SMS tracking. "Start budgeting" on the Other screen
 * saves exactly the plan built; "Skip for now" (Plan screen) leaves setup to
 * the Budget tab's empty state.
 *
 * Runs outside the app shell (no IDB/SyncProvider), so the save path calls
 * the raw server actions directly rather than useSetupBudget /
 * useEnsureBudgetRow, which assume a mounted SyncEngine to drain their queue.
 */
export function OnboardingFlow() {
  const router = useRouter();
  const qc = useQueryClient();
  const haptic = useHaptic();
  const [state, dispatch] = useOnboarding();
  const [busy, setBusy] = useState<"save" | "skip" | "sms" | null>(null);
  const { step } = state;

  // Warm the dashboard route + data so landing after onboarding has no skeleton.
  useEffect(() => {
    router.prefetch("/dashboard");
    // fetchQuery (not prefetchQuery): with staleTime:Infinity prefetchQuery skips
    // an already-cached key, serving a stale snapshot (see lib/db/prefetch.ts).
    qc.fetchQuery({ queryKey: DASHBOARD_KEY, queryFn: () => getDashboardData() }).catch(() => {});
  }, [router, qc]);

  useEffect(() => {
    track("onboarding_step_viewed", { step });
  }, [step]);

  const go = useCallback(
    (next: OnboardingStep, dir: 1 | -1 = 1) => {
      haptic.selection();
      dispatch({ type: "GO", step: next, dir });
    },
    [dispatch, haptic]
  );

  const previous = busy === null ? PREVIOUS[step] : null;
  const back = useCallback(() => {
    if (previous) go(previous, -1);
  }, [go, previous]);

  /** Best-effort: a brand-new user has no budgets, so only the profile's start
   *  day changes. Every answer - the 1st and "No fixed salary" (⇒ 1) included -
   *  is an explicit choice and is saved, so it is never asked again. Returns the
   *  day the profile now holds, or null when nothing was saved. */
  async function applyPayday(): Promise<number | null> {
    const day = state.payday;
    if (day === null) return null;
    try {
      const res = await setBudgetStartDay(day, toISODate(new Date()), { deleteBudgetIds: [], currentEnd: null });
      return res.ok ? day : null;
    } catch {
      return null;
    }
  }

  async function markOnboarded() {
    try {
      await markUserAsOnboarded();
    } catch {
      /* flag is best-effort; dashboard is still reachable */
    }
  }

  /** Pull what onboarding just wrote on the server (start day, budget, its
   *  categories and items) into the on-device cache and warm the screens'
   *  queries, so Home and Budget open filled instead of empty until the next
   *  background sync. Capped, so a slow network never traps the user here. */
  async function syncToDevice() {
    const work = (async () => {
      await hydrateAllTables();
      await prefetchAllQueries(qc);
    })().catch(() => {});
    await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 8000))]);
  }

  function finish(path: "plan" | "skip") {
    track("onboarding_completed", { path });
    router.push("/dashboard");
  }

  async function startBudgeting(withOther: boolean) {
    if (busy || state.payday === null || state.amount <= 0 || !state.draft) return;
    const plan = draftToPlan(state.draft, withOther, () => crypto.randomUUID());
    haptic.success();
    setBusy("save");
    // A failed save falls back to the effective day 1 (the DB trigger stamps
    // the same); the Budget tab asks for the day before the next budget.
    const startDay = (await applyPayday()) ?? 1;
    try {
      // The DB trigger stamps the new budget's range from the profile's start day.
      const label = labelForDate(toISODate(new Date()), startDay);
      const budget = await getBudgetForPeriod(label.month, label.year);
      await setupBudgetPlan(budget.id, plan.total, toServerCategories(plan.categories), null);
    } catch {
      /* best-effort - a network hiccup must never trap the user on onboarding */
    }
    await markOnboarded();
    await syncToDevice();
    if (isAndroidApp()) {
      setBusy(null);
      go("sms");
    } else {
      finish("plan");
    }
  }

  async function skip() {
    if (busy) return;
    haptic.light();
    setBusy("skip");
    await applyPayday();
    await markOnboarded();
    await syncToDevice();
    finish("skip");
  }

  async function allowSms() {
    if (busy) return;
    setBusy("sms");
    let granted = false;
    try {
      granted = (await SmsReader.requestPermission()).granted;
    } catch {
      /* the transaction-alerts setup on Home asks again */
    }
    track("onboarding_sms", { result: granted ? "granted" : "denied" });
    if (granted) haptic.success();
    finish("plan");
  }

  function smsLater() {
    if (busy) return;
    track("onboarding_sms", { result: "later" });
    finish("plan");
  }
  // The budget is saved by the SMS step, so Android back there means "Not now".
  useSheetBackClose(step === "sms", smsLater);

  const itemHandlers = (category: FixedCategoryName) => ({
    onAmount: (key: string, amount: number) => dispatch({ type: "SET_ITEM_AMOUNT", category, key, amount }),
    onName: (key: string, name: string) => dispatch({ type: "SET_ITEM_NAME", category, key, name }),
    onRemove: (key: string) => {
      haptic.light();
      dispatch({ type: "REMOVE_ITEM", category, key });
    },
  });

  const slides: DeckSlide[] = [
    {
      key: "welcome",
      label: "Welcome",
      content: <WelcomeStep onNext={() => go("amount")} />,
    },
    {
      key: "amount",
      label: "Monthly amount",
      content: (
        <AmountStep
          value={state.amount}
          onChange={(amount) => dispatch({ type: "SET_AMOUNT", amount })}
          onNext={() => go("payday")}
        />
      ),
    },
    {
      key: "payday",
      label: "Payday",
      content: (
        <PaydayStep
          value={state.payday}
          onChange={(payday) => dispatch({ type: "SET_PAYDAY", payday })}
          onNext={() => go("plan")}
        />
      ),
    },
    {
      key: "plan",
      label: "Your plan",
      content: (
        <PlanStep
          amount={state.amount}
          payday={state.payday}
          preset={state.preset}
          onPreset={(id) => dispatch({ type: "SET_PRESET", id })}
          onNext={() => {
            dispatch({ type: "OPEN_CATEGORIES" });
            go("needs");
          }}
          onSkip={skip}
          busy={busy === "skip" ? busy : null}
        />
      ),
    },
    ...SPLIT_CATEGORIES.map((category, i): DeckSlide => {
      const step = CATEGORY_STEPS[i];
      const nextStep = CATEGORY_STEPS[i + 1];
      const nextCategory = STEP_CATEGORY[nextStep];
      return {
        key: step,
        label: category,
        content: state.draft ? (
          <CategoryStep
            category={category}
            position={i + 1}
            count={CATEGORY_STEPS.length}
            draft={state.draft}
            nextLabel={nextCategory && nextCategory !== "Other" ? `Next: ${nextCategory}` : "Next"}
            {...itemHandlers(category)}
            onAdd={() => dispatch({ type: "ADD_ITEM", category })}
            onTarget={(amount) => dispatch({ type: "SET_TARGET", category, amount })}
            onNext={() => go(nextStep)}
          />
        ) : null,
      };
    }),
    {
      key: "other",
      label: "Other",
      content: state.draft ? (
        <OtherStep
          draft={state.draft}
          payday={state.payday}
          {...itemHandlers("Other")}
          onAdd={(name) => dispatch({ type: "ADD_ITEM", category: "Other", name })}
          onStart={startBudgeting}
          busy={busy === "save" ? busy : null}
        />
      ) : null,
    },
    {
      key: "sms",
      label: "Track spends automatically",
      content: <SmsStep onAllow={allowSms} onLater={smsLater} busy={busy === "sms"} />,
    },
  ];

  const progressIndex = PROGRESS.indexOf(step);

  return (
    <>
      <KeyboardInset />
      <OnboardingDeck
        slides={slides}
        current={ORDER.indexOf(step)}
        dir={state.dir}
        onBack={previous ? back : undefined}
        progress={progressIndex >= 0 ? { index: progressIndex, total: PROGRESS.length } : undefined}
      />
    </>
  );
}
