"use client";

import { useHaptic } from "@/lib/hooks/useHaptic";
import { QuizQuestionShell } from "../QuizQuestionShell";
import { QuizChip } from "../QuizChip";
import type { QuizAction, QuizAnswersState } from "../useQuizAnswers";
import type { OnboardingDeckHandle } from "../../OnboardingDeck";
import { LIFE_CHIPS } from "@/lib/budget/quizMapping";

const TITLE = "What do you pay for every month?";

export interface Q2LifeProps {
  answers: QuizAnswersState;
  dispatch: (action: QuizAction) => void;
  deckNav: OnboardingDeckHandle;
}

export function Q2Life({ answers, dispatch, deckNav }: Q2LifeProps) {
  const haptic = useHaptic();

  return (
    <QuizQuestionShell
      eyebrow="Question 2 of 5"
      title={TITLE}
      reassurance="Tap everything that sounds like you"
      onSkip={() => {
        haptic.selection();
        dispatch({ type: "SKIP_LIFE" });
        deckNav.next();
      }}
      footer={
        answers.life.length > 0 ? (
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => {
              haptic.selection();
              deckNav.next();
            }}
          >
            Next
          </button>
        ) : null
      }
    >
      <div className="ob-chips" role="group" aria-label={TITLE}>
        {LIFE_CHIPS.map((chip) => (
          <QuizChip
            key={chip.id}
            label={chip.label}
            active={answers.life.includes(chip.id)}
            onToggle={() => {
              haptic.selection();
              dispatch({ type: "TOGGLE_LIFE", id: chip.id });
            }}
          />
        ))}
      </div>
    </QuizQuestionShell>
  );
}
