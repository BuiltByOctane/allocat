"use client";

import { useEffect, useRef, useState, type FocusEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, formatWholeAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import type { FixedCategory } from "@/lib/budget/fixedCategories";
import { ITEM_NAME_MAX, type DraftItem } from "@/lib/budget/planDraft";

export interface PlanItemListProps {
  category: FixedCategory;
  items: DraftItem[];
  onAmount: (key: string, amount: number) => void;
  onName: (key: string, name: string) => void;
  onRemove: (key: string) => void;
  /** Hidden when absent. */
  onAdd?: () => void;
}

/** Keep a focused field clear of the soft keyboard once the stage has shrunk
 *  for it (--keyboard-inset), so typing never happens behind it. */
function revealField(e: FocusEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 320);
}

/**
 * The items of one category on the onboarding category steps — Budget Edit
 * mode's row markup (red minus, tinted tile, name, amount field). Suggested
 * items keep their name; items the user adds get a name field. Amounts are
 * whole units in the user's currency.
 */
export function PlanItemList({ category, items, onAmount, onName, onRemove, onAdd }: PlanItemListProps) {
  const { def } = useCurrency();
  const locale = def.locale;
  const [texts, setTexts] = useState<Record<string, string>>({});
  const listRef = useRef<HTMLUListElement>(null);
  const count = useRef(items.length);

  // A new item: focus its name (or, for a named chip, its amount).
  useEffect(() => {
    const grew = items.length > count.current;
    count.current = items.length;
    if (!grew) return;
    const last = items[items.length - 1];
    if (!last || last.suggested) return;
    const field = last.name ? "amount" : "name";
    listRef.current?.querySelector<HTMLInputElement>(`[data-item="${last.key}"][data-field="${field}"]`)?.focus();
  }, [items]);

  return (
    <ul className="list ob-items" ref={listRef}>
      {items.map((item) => {
        const label = item.name.trim() || "New item";
        return (
          <li key={item.key} className={`budget-edit-row tone-${category.tone}`}>
            <button
              type="button"
              className="budget-remove"
              aria-label={`Remove ${label}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onRemove(item.key)}
            >
              <Icon name="solar:minus-circle-bold" />
            </button>
            <span className="row-icon row-icon--tint" aria-hidden="true">
              <Icon name={category.icon} />
            </span>
            {item.suggested ? (
              <span className="row-title budget-edit-name">{item.name}</span>
            ) : (
              <input
                className="budget-name-input"
                data-item={item.key}
                data-field="name"
                placeholder="Item name"
                maxLength={ITEM_NAME_MAX}
                autoComplete="off"
                enterKeyHint="next"
                aria-label={`${category.name} item name`}
                value={item.name}
                onChange={(e) => onName(item.key, e.target.value)}
                onFocus={revealField}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    listRef.current
                      ?.querySelector<HTMLInputElement>(`[data-item="${item.key}"][data-field="amount"]`)
                      ?.focus();
                  }
                }}
              />
            )}
            <input
              className="budget-amount-input"
              data-item={item.key}
              data-field="amount"
              inputMode="numeric"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="0"
              aria-label={`${label} amount in ${def.code}`}
              value={texts[item.key] ?? amountToInput(item.amount, locale)}
              onChange={(e) => {
                const text = formatWholeAmountInput(e.target.value, locale);
                setTexts((prev) => ({ ...prev, [item.key]: text }));
                onAmount(item.key, parseAmountInput(text, locale));
              }}
              onFocus={revealField}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </li>
        );
      })}
      {onAdd ? (
        <li>
          <button type="button" className="row budget-add" onClick={onAdd}>
            <span className="budget-add-icon" aria-hidden="true">
              <Icon name="solar:add-circle-linear" />
            </span>
            <span className="row-title">Add item</span>
          </button>
        </li>
      ) : null}
    </ul>
  );
}
