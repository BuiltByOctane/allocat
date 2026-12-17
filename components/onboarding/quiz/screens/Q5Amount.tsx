"use client";

import { useState, type CSSProperties } from "react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { QuizQuestionShell } from "../QuizQuestionShell";
import type { QuizAction, QuizAnswersState } from "../useQuizAnswers";
import type { OnboardingDeckHandle } from "../../OnboardingDeck";
import { QUIZ_AMOUNT_ANCHORS } from "@/lib/budget/quizMapping";

export interface Q5AmountProps {
  answers: QuizAnswersState;
  dispatch: (action: QuizAction) => void;
  deckNav: OnboardingDeckHandle;
}

export function Q5Amount({ answers, dispatch, deckNav }: Q5AmountProps) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const [value, setValue] = useState(
    answers.amountSkipped ? "" : String(answers.amount || "")
  );

  const totalNum = parseFloat(value) || 0;

  function commitAndAdvance() {
    haptic.selection();
    dispatch({ type: "SET_AMOUNT", amount: totalNum });
    deckNav.next();
  }

  return (
    <QuizQuestionShell
      eyebrow="Question 5 of 5"
      title="How much do you get to spend each month?"
      reassurance="🔒 Stays on your phone"
      onSkip={() => {
        haptic.selection();
        dispatch({ type: "SKIP_AMOUNT" });
        deckNav.next();
      }}
      footer={
        <button
          className="btn btn--primary"
          type="button"
          onClick={commitAndAdvance}
          disabled={totalNum <= 0}
        >
          Build my budget ✨
        </button>
      }
    >
      <div className="ob-amount-block">
        <label
          className="field-amount ob-amount"
          style={{ "--sym-len": def.symbol.length } as CSSProperties}
        >
          <span className="field-amount-symbol" aria-hidden="true">
            {def.symbol}
          </span>
          <input
            className="field-input"
            type="number"
            inputMode="decimal"
            min="0"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && totalNum > 0) commitAndAdvance();
            }}
            placeholder="e.g. 45000"
            aria-label={`Monthly spending amount in ${def.code}`}
            autoComplete="off"
          />
        </label>

        <div className="ob-anchors" role="group" aria-label="Suggested amounts">
          {QUIZ_AMOUNT_ANCHORS.map((amt) => (
            <button
              key={amt}
              className="chip-filter"
              type="button"
              aria-pressed={totalNum === amt}
              onClick={() => {
                haptic.selection();
                setValue(String(amt));
              }}
            >
              {fmt(amt)}
            </button>
          ))}
        </div>
      </div>
    </QuizQuestionShell>
  );
}
