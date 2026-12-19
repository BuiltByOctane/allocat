"use client";

import { useState } from "react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { Icon } from "@/components/ui/Icon";
import { OptionRow } from "../OptionRow";
import { ordinal } from "@/lib/budget/cycleText";
import { LAST_DAY } from "@/lib/budget/period";

export interface PaydayStepProps {
  /** The chosen start day, or null until the user picks one. */
  value: number | null;
  /** Stores the chosen day. */
  onChange: (day: number) => void;
  /** Moves on once the selection has landed. */
  onNext: () => void;
}

// The date grid offers 1–28; the last day of the month (31, LAST_DAY in
// lib/budget/period.ts) has its own row above it.
const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);
const TITLE = "When does your salary arrive?";

type Choice = "first" | "last" | "pick" | "none";

/** Step 3: the budget cycle's start day. Choosing advances the flow. */
export function PaydayStep({ value, onChange, onNext }: PaydayStepProps) {
  const haptic = useHaptic();
  // Nothing is pre-selected: a new account must say which day (the 1st too).
  // "No fixed salary" stores 1 like "1st of the month"; this only tracks which
  // row shows the checkmark.
  const [choice, setChoice] = useState<Choice | null>(() =>
    value === null ? null : value === 1 ? "first" : value === LAST_DAY ? "last" : "pick"
  );
  const picking = choice === "pick";

  function choose(day: number, delay: number) {
    haptic.selection();
    onChange(day);
    // Let the selection land before the step slides away.
    setTimeout(onNext, delay);
  }

  return (
    <>
      <h1 className="ob-q-title">{TITLE}</h1>
      <p className="ob-lead">Your budget month starts on this day.</p>
      <div
        className={`list ob-options ob-options--icons${picking ? " ob-options--picking" : ""}`}
        role="radiogroup"
        aria-label={TITLE}
      >
        <OptionRow
          label="1st of the month"
          leading={
            <span className="row-icon tone-red" aria-hidden="true">
              <Icon name="solar:calendar-mark-bold" />
            </span>
          }
          active={choice === "first" && value === 1}
          onSelect={() => {
            setChoice("first");
            choose(1, 220);
          }}
        />
        <OptionRow
          label="Last day of the month"
          leading={
            <span className="row-icon tone-orange" aria-hidden="true">
              <Icon name="solar:calendar-date-bold" />
            </span>
          }
          active={choice === "last" && value === LAST_DAY}
          onSelect={() => {
            setChoice("last");
            choose(LAST_DAY, 220);
          }}
        />
        <OptionRow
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
        <OptionRow
          label="No fixed salary"
          leading={
            <span className="row-icon tone-indigo" aria-hidden="true">
              <Icon name="solar:shuffle-bold" />
            </span>
          }
          active={choice === "none" && value === 1}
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
              className="ob-day"
              type="button"
              aria-label={ordinal(d)}
              aria-pressed={value === d}
              onClick={() => choose(d, 180)}
            >
              {d}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
