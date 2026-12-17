"use client";

import { useState } from "react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { Icon } from "@/components/ui/Icon";
import { QuizQuestionShell } from "../QuizQuestionShell";
import { QuizOptionCard } from "../QuizOptionCard";
import type { QuizAction, QuizAnswersState } from "../useQuizAnswers";
import type { OnboardingDeckHandle } from "../../OnboardingDeck";
import { ordinal } from "@/lib/budget/cycleText";
import { LAST_DAY } from "@/lib/budget/period";

export interface Q0PaydayProps {
  answers: QuizAnswersState;
  dispatch: (action: QuizAction) => void;
  deckNav: OnboardingDeckHandle;
}

// 1–28 plus 31 = "last day of the month" (lib/budget/period.ts LAST_DAY).
const DAYS = [...Array.from({ length: 28 }, (_, i) => i + 1), LAST_DAY];
const TITLE = "When does your salary arrive?";

type Choice = "first" | "pick" | "none";

export function Q0Payday({ answers, dispatch, deckNav }: Q0PaydayProps) {
  const haptic = useHaptic();
  // Nothing is pre-selected: a new account must say which day (the 1st too).
  // "No fixed salary" stores 1 like "1st of the month"; this only tracks which
  // row shows the checkmark.
  const [choice, setChoice] = useState<Choice | null>(() =>
    answers.payday === null ? null : answers.payday === 1 ? "first" : "pick"
  );
  const picking = choice === "pick";

  function choose(payday: number, delay: number) {
    haptic.selection();
    dispatch({ type: "SET_PAYDAY", payday });
    // Let the selection land before the step slides away.
    setTimeout(() => deckNav.next(), delay);
  }

  return (
    <QuizQuestionShell
      eyebrow="One last thing"
      title={TITLE}
      reassurance="📅 Your budget month will start on this day."
      onSkip={() => {
        haptic.selection();
        dispatch({ type: "SKIP_PAYDAY" });
        deckNav.next();
      }}
    >
      <div
        className={`list ob-options ob-options--icons${picking ? " ob-options--picking" : ""}`}
        role="radiogroup"
        aria-label={TITLE}
      >
        <QuizOptionCard
          label="1st of the month"
          leading={
            <span className="row-icon tone-red" aria-hidden="true">
              <Icon name="solar:calendar-mark-bold" />
            </span>
          }
          active={choice === "first" && answers.payday === 1}
          onSelect={() => {
            setChoice("first");
            choose(1, 220);
          }}
        />
        <QuizOptionCard
          label="Pick a date"
          leading={
            <span className="row-icon tone-blue" aria-hidden="true">
              <Icon name="solar:calendar-search-bold" />
            </span>
          }
          active={picking}
          onSelect={() => {
            haptic.selection();
            setChoice("pick");
          }}
        />
        <QuizOptionCard
          label="No fixed salary"
          leading={
            <span className="row-icon tone-indigo" aria-hidden="true">
              <Icon name="solar:shuffle-bold" />
            </span>
          }
          active={choice === "none" && answers.payday === 1}
          onSelect={() => {
            setChoice("none");
            choose(1, 220);
          }}
        />
      </div>
      {picking ? (
        <div className="ob-days" role="group" aria-label="Salary day">
          {DAYS.map((d) => (
            <button
              key={d}
              className={d === LAST_DAY ? "ob-day ob-day--last" : "ob-day"}
              type="button"
              aria-label={d === LAST_DAY ? "Last day of the month" : ordinal(d)}
              aria-pressed={answers.payday === d && !answers.paydaySkipped}
              onClick={() => choose(d, 180)}
            >
              {d === LAST_DAY ? "Last day of month" : d}
            </button>
          ))}
        </div>
      ) : null}
    </QuizQuestionShell>
  );
}
