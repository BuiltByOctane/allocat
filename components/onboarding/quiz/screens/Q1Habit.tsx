"use client";

import { useHaptic } from "@/lib/hooks/useHaptic";
import { QuizQuestionShell } from "../QuizQuestionShell";
import { QuizOptionCard } from "../QuizOptionCard";
import type { QuizAction, QuizAnswersState } from "../useQuizAnswers";
import type { OnboardingDeckHandle } from "../../OnboardingDeck";
import type { HabitId } from "@/lib/budget/quizMapping";

const OPTIONS: { id: HabitId; emoji: string; label: string }[] = [
  { id: "no-savings", emoji: "😅", label: "It just… goes. Not sure where." },
  { id: "bills-first", emoji: "🧾", label: "Big bills first, the rest disappears" },
  { id: "save-first", emoji: "🐿️", label: "I put some aside before spending" },
];

const TITLE = "Where does your money usually go?";

export interface Q1HabitProps {
  answers: QuizAnswersState;
  dispatch: (action: QuizAction) => void;
  deckNav: OnboardingDeckHandle;
}

export function Q1Habit({ answers, dispatch, deckNav }: Q1HabitProps) {
  const haptic = useHaptic();

  function select(id: HabitId) {
    haptic.selection();
    dispatch({ type: "SET_HABIT", habit: id });
    // Let the checkmark land before the step slides away.
    setTimeout(() => deckNav.next(), 220);
  }

  return (
    <QuizQuestionShell
      eyebrow="Question 1 of 5"
      title={TITLE}
      reassurance="Be honest — no one's judging 🐱"
      onSkip={() => {
        haptic.selection();
        dispatch({ type: "SKIP_HABIT" });
        deckNav.next();
      }}
    >
      <div className="list ob-options" role="radiogroup" aria-label={TITLE}>
        {OPTIONS.map((o) => (
          <QuizOptionCard
            key={o.id}
            emoji={o.emoji}
            label={o.label}
            active={!answers.habitSkipped && answers.habit === o.id}
            onSelect={() => select(o.id)}
          />
        ))}
      </div>
    </QuizQuestionShell>
  );
}
