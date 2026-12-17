"use client";

import { useHaptic } from "@/lib/hooks/useHaptic";
import { QuizQuestionShell } from "../QuizQuestionShell";
import { QuizOptionCard } from "../QuizOptionCard";
import type { QuizAction, QuizAnswersState } from "../useQuizAnswers";
import type { OnboardingDeckHandle } from "../../OnboardingDeck";
import type { DreamId } from "@/lib/budget/quizMapping";

const OPTIONS: { id: DreamId; emoji: string; label: string }[] = [
  { id: "emergency-fund", emoji: "🛟", label: "Money in the bank for emergencies" },
  { id: "trip", emoji: "✈️", label: "A trip I've been putting off" },
  { id: "big-purchase", emoji: "📱", label: "Something big — phone, bike, laptop" },
  { id: "no-stress", emoji: "😌", label: "Just no more month-end stress" },
];

const TITLE = "Six months from now, what would feel amazing?";

export interface Q3DreamProps {
  answers: QuizAnswersState;
  dispatch: (action: QuizAction) => void;
  deckNav: OnboardingDeckHandle;
}

export function Q3Dream({ answers, dispatch, deckNav }: Q3DreamProps) {
  const haptic = useHaptic();

  function select(id: DreamId) {
    haptic.selection();
    dispatch({ type: "SET_DREAM", dream: id });
    // Let the checkmark land before the step slides away.
    setTimeout(() => deckNav.next(), 220);
  }

  return (
    <QuizQuestionShell
      eyebrow="Question 3 of 5"
      title={TITLE}
      reassurance="Your plan gets named after this ✨"
      onSkip={() => {
        haptic.selection();
        dispatch({ type: "SKIP_DREAM" });
        deckNav.next();
      }}
    >
      <div className="list ob-options" role="radiogroup" aria-label={TITLE}>
        {OPTIONS.map((o) => (
          <QuizOptionCard
            key={o.id}
            emoji={o.emoji}
            label={o.label}
            active={!answers.dreamSkipped && answers.dream === o.id}
            onSelect={() => select(o.id)}
          />
        ))}
      </div>
    </QuizQuestionShell>
  );
}
