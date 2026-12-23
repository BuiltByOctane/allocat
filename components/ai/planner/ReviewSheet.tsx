"use client";

import { useMemo, useState } from "react";
import { Sheet, Switch } from "@/components/kit";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, parseAmountInput } from "@/lib/budget/amountInput";
import type { ChangeCard } from "@/lib/ai/planner/changes";
import { lineOf } from "./ChangeCardView";
import {
  buildCard,
  fieldKey,
  fieldsOf,
  initialDraft,
  type Draft,
} from "./reviewDraft";

/**
 * Review a Planner card before Apply: every change can be turned off, and
 * its amounts and names edited. Apply sends the edited card; Apply itself
 * re-checks it against the phone's data, as for an unedited card.
 */
export function ReviewSheet({
  card,
  open,
  onOpenChange,
  fmt,
  onApply,
}: {
  card: ChangeCard | null;
  open: boolean;
  onOpenChange(open: boolean): void;
  fmt(n: number): string;
  onApply(card: ChangeCard, edited: boolean): void;
}) {
  return (
    <Sheet
      open={open && !!card}
      onOpenChange={onOpenChange}
      title={card?.title}
      description="Nothing changes until you apply. Edit any value, or switch off what you don't want."
      className="review-sheet"
    >
      {/* Keyed so each opened card starts from its own values. */}
      {card ? (
        <ReviewBody
          key={card.id}
          card={card}
          fmt={fmt}
          onApply={onApply}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </Sheet>
  );
}

function ReviewBody({
  card,
  fmt,
  onApply,
  onClose,
}: {
  card: ChangeCard;
  fmt(n: number): string;
  onApply(card: ChangeCard, edited: boolean): void;
  onClose(): void;
}) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const locale = def.locale;
  const [draft, setDraft] = useState<Draft>(() =>
    initialDraft(card, (n) => amountToInput(n, locale)),
  );
  const [showErrors, setShowErrors] = useState(false);

  const result = useMemo(
    () => buildCard(card, draft, (t) => parseAmountInput(t, locale)),
    [card, draft, locale],
  );

  const errors = showErrors && !result.ok ? result.errors : {};
  const count = result.count;

  const apply = () => {
    if (!result.ok) {
      setShowErrors(true);
      haptic.error();
      return;
    }
    if (result.count === 0) return;
    onApply(result.card, result.edited);
    onClose();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <ol className="review-list">
        {card.changes.map((c, i) => {
          const on = draft.include[i];
          const line = lineOf(c, fmt);
          const fields = fieldsOf(c);
          return (
            <li key={i} className={`review-change${on ? "" : " is-off"}`}>
              <div className="review-change-head">
                <span className="review-change-what">
                  <span className="review-change-title">{line.title}</span>
                  {line.value ? (
                    <span className="review-change-value">{line.value}</span>
                  ) : null}
                </span>
                <Switch
                  checked={on}
                  label={`Include ${line.title}`}
                  onChange={(next) => {
                    haptic.selection();
                    setDraft((d) => ({
                      ...d,
                      include: d.include.map((v, j) => (j === i ? next : v)),
                    }));
                  }}
                />
              </div>
              {on && fields.length ? (
                <div className="review-fields">
                  {fields.map((f) => {
                    const key = fieldKey(i, f.path);
                    const value = draft.values[key] ?? "";
                    const set = (v: string) =>
                      setDraft((d) => ({
                        ...d,
                        values: { ...d.values, [key]: v },
                      }));
                    const sub = f.path.length > 3;
                    return (
                      <div
                        key={key}
                        className={`review-field${sub ? " is-sub" : ""}`}
                      >
                        {f.kind === "amount" ? (
                          <AmountField
                            label={f.label}
                            value={value}
                            onChange={set}
                          />
                        ) : (
                          <label className="field">
                            <span className="field-label">{f.label}</span>
                            <input
                              className="field-input"
                              maxLength={60}
                              autoComplete="off"
                              value={value}
                              onChange={(e) => set(e.target.value)}
                            />
                          </label>
                        )}
                        {errors[key] ? (
                          <p className="review-error" role="alert">
                            {errors[key]}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {on && errors[String(i)] ? (
                <p className="review-error" role="alert">
                  {errors[String(i)]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="sheet-actions">
        <button
          type="submit"
          className="btn btn--primary"
          disabled={count === 0}
        >
          {count === 0
            ? "Nothing to apply"
            : count === 1
              ? "Apply 1 change"
              : `Apply ${count} changes`}
        </button>
      </div>
    </form>
  );
}
