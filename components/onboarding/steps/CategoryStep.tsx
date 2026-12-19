"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, formatWholeAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import { fixedCategory } from "@/lib/budget/fixedCategories";
import { leftToAssign, otherFunding, type PlanDraft, type SplitCategory } from "@/lib/budget/planDraft";
import { PlanItemList } from "./PlanItemList";

export interface CategoryStepProps {
  category: SplitCategory;
  /** 1-based position among the category steps, and how many there are. */
  position: number;
  count: number;
  draft: PlanDraft;
  /** Label of the primary button ("Next: Wants", "Next"). */
  nextLabel: string;
  onTarget: (amount: number) => void;
  onAmount: (key: string, amount: number) => void;
  onName: (key: string, name: string) => void;
  onRemove: (key: string) => void;
  onAdd: () => void;
  onNext: () => void;
}

const LEAD: Record<SplitCategory, string> = {
  Needs: "The bills you can't skip. Set what each one takes this month.",
  Wants: "The fun stuff. Give each a limit you're happy with.",
  Savings: "Money you keep for later. Split it however you like.",
};

/**
 * One split category (Needs, Wants or Savings): an editable total that starts
 * at the split's share, and its suggested items with empty amounts to fill in,
 * plus items the user adds. What the items leave stays "not assigned"; going
 * over the category's total blocks Next.
 */
export function CategoryStep({
  category,
  position,
  count,
  draft,
  nextLabel,
  onTarget,
  onAmount,
  onName,
  onRemove,
  onAdd,
  onNext,
}: CategoryStepProps) {
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const locale = def.locale;
  const fixed = fixedCategory(category)!;
  const target = draft.targets[category];
  const [text, setText] = useState<string | null>(null);
  const left = leftToAssign(draft, category);
  const over = left < 0;
  // Category totals above what the user typed raise the monthly total.
  const monthly = otherFunding(draft, false).total;
  const raised = monthly > draft.total;

  return (
    <>
      <header className="ob-cat-head">
        <span className={`row-icon row-icon--tint tone-${fixed.tone}`} aria-hidden="true">
          <Icon name={fixed.icon} />
        </span>
        <div className="ob-cat-head-body">
          <h1 className="ob-q-title">{category}</h1>
        </div>
        <span className="ob-cat-count">
          {position} of {count}
        </span>
      </header>
      <p className="ob-lead">{LEAD[category]}</p>

      <label className="ob-cat-total">
        <span className="ob-cat-total-label">Total for {category}</span>
        <span className="ob-cat-total-field">
          <span className="ob-cat-total-symbol" aria-hidden="true">
            {def.symbol}
          </span>
          <input
            className="ob-cat-total-input"
            inputMode="numeric"
            enterKeyHint="done"
            autoComplete="off"
            placeholder="0"
            aria-label={`Total for ${category} in ${def.code}`}
            value={text ?? amountToInput(target, locale)}
            onChange={(e) => {
              const next = formatWholeAmountInput(e.target.value, locale);
              setText(next);
              onTarget(parseAmountInput(next, locale));
            }}
            onBlur={() => setText(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          <Icon name="solar:pen-2-linear" className="ob-cat-total-edit" />
        </span>
      </label>

      <PlanItemList
        category={fixed}
        items={draft.items[category]}
        onAmount={onAmount}
        onName={onName}
        onRemove={onRemove}
        onAdd={onAdd}
      />

      <div className="ob-actions ob-actions--pin btn-stack">
        <p className={`ob-left${over ? " is-over" : left === 0 ? " is-zero" : ""}`} role="status">
          <span>{over ? `Over in ${category} by` : `Left to assign in ${category}:`}</span>
          <b>{fmt(Math.abs(left))}</b>
        </p>
        {over ? (
          <p className="ob-left-hint">Lower an item or raise the total for {category}.</p>
        ) : raised ? (
          <p className="ob-left-hint">Your monthly budget becomes {fmt(monthly)}.</p>
        ) : left > 0 ? (
          <p className="ob-left-hint">Anything left stays “not assigned” on your Budget tab.</p>
        ) : null}
        <button className="btn btn--primary" type="button" disabled={over} onClick={onNext}>
          {nextLabel}
        </button>
      </div>
    </>
  );
}
