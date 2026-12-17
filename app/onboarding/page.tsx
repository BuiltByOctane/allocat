"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  OnboardingDeck,
  type DeckSlide,
} from "@/components/onboarding/OnboardingDeck";
import { OnboardingCard } from "@/components/onboarding/OnboardingCard";
import {
  QuizInviteActions,
  QuizInviteCard,
  TEACHING_SLIDES,
} from "@/components/onboarding/onboardingSlides";
import { QuizFlow } from "@/components/onboarding/quiz/QuizFlow";
import { markUserAsOnboarded } from "@/lib/actions/profile";
import { track } from "@/lib/analytics/client";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { getDashboardData } from "@/lib/actions/dashboard";

export default function OnboardingFlow() {
  const router = useRouter();
  const qc = useQueryClient();
  const [mode, setMode] = useState<"tour" | "quiz">("tour");
  const [skipping, setSkipping] = useState(false);

  // Warm the dashboard route + data so landing after onboarding has no skeleton.
  useEffect(() => {
    router.prefetch("/dashboard");
    // fetchQuery (not prefetchQuery): with staleTime:Infinity prefetchQuery skips
    // an already-cached key, serving a stale snapshot (see lib/db/prefetch.ts).
    qc.fetchQuery({
      queryKey: DASHBOARD_KEY,
      queryFn: () => getDashboardData(),
    }).catch(() => {});
  }, [router, qc]);

  async function skipToExplore() {
    if (skipping) return;
    setSkipping(true);
    track("onboarding_completed", { path: "explore" });
    try {
      await markUserAsOnboarded();
    } catch {
      /* flag is best-effort; dashboard is still reachable */
    }
    router.push("/dashboard");
  }

  if (mode === "quiz") {
    return <QuizFlow
        onDone={() => {
          track("onboarding_completed", { path: "quiz" });
          router.push("/dashboard");
        }}
      />;
  }

  const slides: DeckSlide[] = [
    ...TEACHING_SLIDES.map((s) => ({
      key: s.key,
      label: s.label,
      className: "ob-teach",
      content: (
        <OnboardingCard
          eyebrow={s.eyebrow}
          icon={s.icon}
          title={s.title}
          body={s.body}
          visual={s.visual}
        />
      ),
    })),
    {
      key: "invite",
      label: "Your budget",
      className: "ob-teach",
      content: <QuizInviteCard />,
      actions: (
        <QuizInviteActions
          onBuildBudget={() => setMode("quiz")}
          onSkip={skipToExplore}
          skipping={skipping}
        />
      ),
    },
  ];

  return <OnboardingDeck variant="tour" slides={slides} />;
}
