"use client";

import { Icon } from "@/components/ui/Icon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { fixedCategory } from "@/lib/budget/fixedCategories";
import { OTHER_SUGGESTIONS, otherFunding, type PlanDraft } from "@/lib/budget/planDraft";
import { PlanItemList } from "./PlanItemList";

export interface OtherStepProps {
  draft: PlanDraft;
  /** Start is blocked until a start day is chosen. */
  payday: number | null;
  onAmount: (key: string, amount: number) => void;
  onName: (key: string, name: string) => void;
  onRemove: (key: string) => void;
  /** Add an item, named (a suggestion chip) or blank ("Add item"). */
  onAdd: (name?: string) => void;
  /** Save the plan; `withOther` false = Other stays empty at 0. */
  onStart: (withOther: boolean) => void;
  busy: "save" | null;
}

/**
 * The last category step: an optional Other category. Its money comes from
 * what Needs/Wants/Savings left unassigned first; anything beyond that raises
 * the monthly total — both shown live. "Start budgeting" saves the plan (with
 * Other's items, if any); "Skip Other" saves it with Other left at 0.
 */
export function OtherStep({ draft, payday, onAmount, onName, onRemove, onAdd, onStart, busy }: OtherStepProps) {
  const fmt = useFormatCurrency();
  const fixed = fixedCategory("Other")!;
  const items = draft.items.Other;
  const funding = otherFunding(draft);
  const taken = new Set(items.map((i) => i.name.trim().toLowerCase()));
  const chips = OTHER_SUGGESTIONS.filter((name) => !taken.has(name.toLowerCase()));
  const hasItems = items.length > 0;

  return (
    <>
      <header className="ob-cat-head">
        <span className={`row-icon row-icon--tint tone-${fixed.tone}`} aria-hidden="true">
          <Icon name={fixed.icon} />
        </span>
        <div className="ob-cat-head-body">
          <h1 className="ob-q-title">Need an Other category?</h1>
        </div>
      </header>
      <p className="ob-lead">
        For things that don&apos;t fit Needs, Wants or Savings — like gifts, pets or a doctor&apos;s visit. Optional.
      </p>

      {chips.length > 0 ? (
        <div className="chip-wrap ob-chips" role="group" aria-label="Suggestions">
          {chips.map((name) => (
            <button key={name} type="button" className="chip-filter" onClick={() => onAdd(name)}>
              <Icon name="solar:add-circle-linear" />
              {name}
            </button>
          ))}
        </div>
      ) : null}

      <PlanItemList
        category={fixed}
        items={items}
        onAmount={onAmount}
        onName={onName}
        onRemove={onRemove}
        onAdd={() => onAdd()}
      />

      <dl className="ob-funding" role="status">
        {funding.other > 0 ? (
          <>
            <div>
              <dt>From not assigned</dt>
              <dd>{fmt(funding.fromUnassigned)}</dd>
            </div>
            {funding.addedToTotal > 0 ? (
              <>
                <div>
                  <dt>Added to your monthly budget</dt>
                  <dd>{fmt(funding.addedToTotal)}</dd>
                </div>
                <div className="is-total">
                  <dt>New monthly budget</dt>
                  <dd>{fmt(funding.total)}</dd>
                </div>
              </>
            ) : null}
          </>
        ) : (
          <div>
            <dt>Not assigned so far</dt>
            <dd>{fmt(funding.unassigned)}</dd>
          </div>
        )}
      </dl>
      <p className="ob-left-hint ob-funding-hint">
        Other is paid from money you haven&apos;t assigned first; anything more adds to your monthly budget.
      </p>

      <div className="ob-actions ob-actions--pin btn-stack">
        <button
          className="btn btn--primary"
          type="button"
          onClick={() => onStart(hasItems)}
          disabled={busy !== null || payday === null}
          aria-busy={busy === "save"}
        >
          <span className="spinner" aria-hidden="true" />
          <span>{busy === "save" ? "Setting up…" : "Start budgeting"}</span>
        </button>
        {hasItems ? (
          <button className="btn btn--plain" type="button" onClick={() => onStart(false)} disabled={busy !== null}>
            Skip Other
          </button>
        ) : null}
      </div>
    </>
  );
}
