"use client";

import { Icon } from "@/components/ui/Icon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { fixedCategory } from "@/lib/budget/fixedCategories";
import { leftToAssign, type PlanDraft, type SplitCategory } from "@/lib/budget/planDraft";
import { PlanItemList } from "./PlanItemList";

export interface CategoryStepProps {
  category: SplitCategory;
  /** 1-based position among the category steps, and how many there are. */
  position: number;
  count: number;
  draft: PlanDraft;
  /** Label of the primary button ("Next: Wants", "Next"). */
  nextLabel: string;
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
 * One split category's items (Needs, Wants or Savings): the suggested starter
 * items prefilled to fill the category's amount, editable, removable, plus
 * items the user adds. The category's amount is fixed by the split; what the
 * items leave stays "not assigned", and going over blocks Next.
 */
export function CategoryStep({
  category,
  position,
  count,
  draft,
  nextLabel,
  onAmount,
  onName,
  onRemove,
  onAdd,
  onNext,
}: CategoryStepProps) {
  const fmt = useFormatCurrency();
  const fixed = fixedCategory(category)!;
  const left = leftToAssign(draft, category);
  const over = left < 0;

  return (
    <>
      <header className="ob-cat-head">
        <span className={`row-icon row-icon--tint tone-${fixed.tone}`} aria-hidden="true">
          <Icon name={fixed.icon} />
        </span>
        <div className="ob-cat-head-body">
          <h1 className="ob-q-title">{category}</h1>
          <p className="ob-cat-amount">{fmt(draft.targets[category])}</p>
        </div>
        <span className="ob-cat-count">
          {position} of {count}
        </span>
      </header>
      <p className="ob-lead">{LEAD[category]}</p>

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
        {left > 0 ? <p className="ob-left-hint">Anything left stays “not assigned” on your Budget tab.</p> : null}
        {over ? <p className="ob-left-hint">Lower an item to fit {fmt(draft.targets[category])}.</p> : null}
        <button className="btn btn--primary" type="button" disabled={over} onClick={onNext}>
          {nextLabel}
        </button>
      </div>
    </>
  );
}
