"use client";

import { useState } from "react";
import { NavAction } from "@/components/kit";
import { CategoryTiles } from "@/components/budget/edit/parts";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { formatAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { fitFontSize } from "@/lib/utils/fitText";

/** First step of a budget made from scratch: only its total. */
export function TotalStep({
  monthName,
  previous,
  tiles,
  onSet,
  onCancel,
}: {
  monthName: string;
  previous: { label: string; totalBudget: number } | null;
  tiles: Parameters<typeof CategoryTiles>[0]["tiles"];
  onSet: (total: number) => void;
  onCancel: () => void;
}) {
  const fmt = useFormatCurrency();
  const { locale } = useCurrency().def;
  const [text, setText] = useState("");
  const total = parseAmountInput(text, locale);
  return (
    <form
      className="budget-editor edit-first"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (total > 0) onSet(total);
      }}
    >
      <header className="budget-topbar">
        <NavAction type="button" onClick={onCancel}>
          Cancel
        </NavAction>
      </header>
      <section className="edit-hero">
        <label className="edit-hero-label" htmlFor="edit-first-total">
          Budget for {monthName}
        </label>
        <div className="edit-first-field" style={{ fontSize: fitFontSize(text, 48, 24, 9) }}>
          <CurrencySymbol />
          <input
            id="edit-first-total"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
            placeholder="0"
            size={Math.max(1, text.length)}
            value={text}
            onChange={(e) => setText(formatAmountInput(e.target.value, locale))}
          />
        </div>
        {previous && previous.totalBudget > 0 && (
          <p className="edit-hero-label">
            {previous.label} was {fmt(previous.totalBudget)}
          </p>
        )}
      </section>
      <div className="edit-first-tiles" inert>
        <CategoryTiles tiles={tiles} selected={null} onSelect={() => {}} />
      </div>
      <button type="submit" className="btn btn--primary" disabled={total <= 0}>
        Set budget
      </button>
    </form>
  );
}

/** "Tap to add": names to start an empty category with. */
export function SuggestionChips({ names, onPick }: { names: string[]; onPick: (name: string) => void }) {
  return (
    <div className="edit-suggest">
      <p>Tap to add</p>
      <div className="chip-wrap">
        {names.map((name) => (
          <button
            key={name}
            type="button"
            className="edit-suggest-chip"
            // Keeps focus until the new row takes it, so the list does not shift under the tap.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(name)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
