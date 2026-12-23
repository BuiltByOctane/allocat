"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, formatWholeAmountInput, parseAmountInput } from "@/lib/budget/amountInput";

export interface AmountStepProps {
  /** Monthly total so far (whole units, 0 = none). */
  value: number;
  onChange: (amount: number) => void;
  onNext: () => void;
}

const TITLE = "How much can you spend each month?";

/** Step 2: the monthly budget total, typed into one big amount field. */
export function AmountStep({ value, onChange, onNext }: AmountStepProps) {
  const { def } = useCurrency();
  const [text, setText] = useState(() => amountToInput(value, def.locale));
  const amount = parseAmountInput(text, def.locale);

  function update(raw: string) {
    const next = formatWholeAmountInput(raw, def.locale);
    setText(next);
    onChange(parseAmountInput(next, def.locale));
  }

  // Focus once the step has slid in (OnboardingDeck enter: 0.42s). Focusing
  // mid-slide made the browser scroll the field into view during the
  // animation, which made the screen jump.
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 450);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      <h1 className="ob-q-title">{TITLE}</h1>
      <p className="ob-lead">This becomes your monthly budget. You can change it any time.</p>
      <label className="field-amount ob-amount" style={{ "--sym-len": def.symbol.length } as CSSProperties}>
        <CurrencySymbol className="field-amount-symbol" />
        <input
          className="field-input"
          inputMode="numeric"
          enterKeyHint="next"
          autoComplete="off"
          ref={inputRef}
          placeholder="0"
          aria-label={`${TITLE} Amount in ${def.code}`}
          value={text}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && amount > 0) onNext();
          }}
        />
      </label>
      <div className="ob-actions btn-stack">
        <button className="btn btn--primary" type="button" disabled={amount <= 0} onClick={onNext}>
          Continue
        </button>
      </div>
    </>
  );
}
