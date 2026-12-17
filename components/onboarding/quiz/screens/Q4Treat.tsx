"use client";

import { useHaptic } from "@/lib/hooks/useHaptic";
import { QuizQuestionShell } from "../QuizQuestionShell";
import { QuizChip } from "../QuizChip";
import type { QuizAction, QuizAnswersState } from "../useQuizAnswers";
import type { OnboardingDeckHandle } from "../../OnboardingDeck";
import { TREAT_CHIPS } from "@/lib/budget/quizMapping";

const TITLE = "What's your can't-give-it-up treat?";

export interface Q4TreatProps {
  answers: QuizAnswersState;
  dispatch: (action: QuizAction) => void;
  deckNav: OnboardingDeckHandle;
}

export function Q4Treat({ answers, dispatch, deckNav }: Q4TreatProps) {
  const haptic = useHaptic();

  return (
    <QuizQuestionShell
      eyebrow="Question 4 of 5"
      title={TITLE}
      reassurance="🐾 We'll protect a treat budget — always."
      onSkip={() => {
        haptic.selection();
        dispatch({ type: "SKIP_TREAT" });
        deckNav.next();
      }}
      footer={
        answers.treat.length > 0 ? (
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
        {TREAT_CHIPS.map((chip) => (
          <QuizChip
            key={chip.id}
            label={chip.label}
            active={answers.treat.includes(chip.id)}
            onToggle={() => {
              haptic.selection();
              dispatch({ type: "TOGGLE_TREAT", id: chip.id });
            }}
          />
        ))}
      </div>
    </QuizQuestionShell>
  );
}
