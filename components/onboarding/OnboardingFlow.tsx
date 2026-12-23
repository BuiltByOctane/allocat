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
import { toISODate } from "@/lib/budget/period";
import { completeOnboarding } from "@/lib/actions/onboarding";
import { getDashboardData } from "@/lib/actions/dashboard";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { hydrateAllTables } from "@/lib/db/hydrate";
import { BrandMark } from "@/components/brand/Brand";
import { refreshAfterFirstPull } from "@/lib/providers/coldStart";
import { syncPlanToDevice } from "./syncPlan";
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
  /** Full-screen "Making your budget" while the plan is saved and pulled onto the device. */
  const [making, setMaking] = useState<{ status: "working" | "failed"; withOther: boolean } | null>(null);
  const { step } = state;

  // Warm the dashboard route + data so landing after onboarding has no skeleton.
  useEffect(() => {
    router.prefetch("/dashboard");
    // fetchQuery (not prefetchQuery): with staleTime:Infinity prefetchQuery skips
    // an already-cached key, serving a stale snapshot (see lib/db/prefetch.ts).
    qc.fetchQuery({ queryKey: DASHBOARD_KEY, queryFn: () => getDashboardData() }).catch(() => {});
    // Fill the on-device cache while the user answers, so after "Start
    // budgeting" only the few tables the save touched need pulling.
    void hydrateAllTables().catch(() => {});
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

  /** Save the payday, the plan (null = skip) and the onboarded flag in ONE
   *  server request (lib/actions/onboarding.ts). Every answer, the 1st and
   *  "No fixed salary" (= 1) included, is an explicit choice and is saved, so it
   *  is never asked again. Best-effort: never throws. */
  async function save(plan: { total: number; categories: ReturnType<typeof toServerCategories> } | null): Promise<boolean> {
    try {
      await completeOnboarding({ startDay: state.payday, today: toISODate(new Date()), plan });
      return true;
    } catch {
      return false;
    }
  }

  /** Pull what onboarding just wrote on the server (start day, budget, its
   *  categories and items) into the on-device cache, warm the screens' queries
   *  and mark everything cached before the save stale, so Home opens with the
   *  plan. The first hydrate may be the warm-up started on mount, still in
   *  flight from before the save; the second pulls what the save changed. */
  function syncToDevice(timeoutMs: number) {
    return syncPlanToDevice({
      pull: async () => {
        await hydrateAllTables();
        await hydrateAllTables();
      },
      prefetch: () => prefetchAllQueries(qc),
      refreshAll: () => refreshAfterFirstPull(qc),
      timeoutMs,
    });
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
    setMaking({ status: "working", withOther });
    const t0 = performance.now();
    const saved = await save({ total: plan.total, categories: toServerCategories(plan.categories) });
    if (!saved) {
      // Landing on Home now would show "no budget": stay and offer a retry.
      setBusy(null);
      setMaking({ status: "failed", withOther });
      return;
    }
    const t1 = performance.now();
    // Generous cap: the user sees "Making your budget" meanwhile, and a pull
    // still running after it lands on Home through the background sync.
    await syncToDevice(30_000);
    if (process.env.NODE_ENV === "development") {
      console.info(`[onboarding] save ${Math.round(t1 - t0)}ms · sync ${Math.round(performance.now() - t1)}ms`);
    }
    setMaking(null);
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
    await save(null);
    await syncToDevice(8_000);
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
          custom={state.custom}
          onPreset={(id) => dispatch({ type: "SET_PRESET", id })}
          onCustom={(category, amount) => dispatch({ type: "SET_CUSTOM", category, amount })}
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
      {making && (
        <div className="ob-making" role="status" aria-live="polite">
          <span className="auth-app-icon ob-app-icon">
            <BrandMark />
          </span>
          {making.status === "working" ? (
            <>
              <span className="ob-making-spinner" aria-hidden />
              <h1 className="ob-title">Making your budget</h1>
              <p className="ob-body">Setting up your categories and items. This takes a few seconds.</p>
            </>
          ) : (
            <>
              <h1 className="ob-title">Couldn&apos;t save your budget</h1>
              <p className="ob-body">Check your connection and try again. Nothing you entered is lost.</p>
              <div className="ob-actions btn-stack">
                <button className="btn btn--primary" type="button" onClick={() => void startBudgeting(making.withOther)}>
                  Try again
                </button>
                <button className="btn btn--plain" type="button" onClick={() => setMaking(null)}>
                  Back
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
