"use client";

import { useReducer, useState } from "react";
import { formatCurrency } from "@/lib/number-format";
import { sanitizeAmountInput } from "@/lib/utils/amountInput";
import {
  initSplitParts,
  resolveSplitAmounts,
  splitPartsReducer,
  validateSplit,
  type SplitPartDraft,
  type SplitPartsAction,
} from "@/lib/sms/split";
import {
  AllocateItemList,
  CategoryPickList,
  ItemField,
  type AllocateCategory,
  type AllocatePickerItem,
} from "@/components/sms/AllocateSheet";
import { Icon } from "@/components/ui/Icon";

interface SplitPartRowsProps {
  total: number;
  parts: SplitPartDraft[];
  dispatch: (action: SplitPartsAction) => void;
  items: AllocatePickerItem[];
  /** Raw typed text per row so "12." and empty stay editable. */
  texts: Record<number, string>;
  setTexts: (next: Record<number, string>) => void;
  onPickItem: (index: number) => void;
  money: (n: number) => string;
}

/**
 * The parts editor (kit `.split-parts` markup): item field + amount per part,
 * the last part shows whatever is left. Stateless — the caller owns the
 * `splitPartsReducer` state, so the log sheet can keep it while a sub-view or
 * the item editor is open.
 */
export function SplitPartRows({
  total,
  parts,
  dispatch,
  items,
  texts,
  setTexts,
  onPickItem,
  money,
}: SplitPartRowsProps) {
  const { remainder } = validateSplit(total, parts);
  const amounts = resolveSplitAmounts(total, parts);
  const lastIdx = parts.length - 1;
  const itemById = new Map(items.map((i) => [i.id, i]));

  return (
    <>
      <ul className="split-parts">
        {parts.map((p, i) => {
          const it = p.budgetItemId ? itemById.get(p.budgetItemId) : undefined;
          return (
            <li key={i} className="split-part">
              <ItemField item={it} label={`Part ${i + 1} budget item`} onClick={() => onPickItem(i)} />
              {i === lastIdx ? (
                <span className={`split-rest${remainder <= 0 ? " is-negative" : ""}`} aria-label="Rest of the total">
                  {money(amounts[i] ?? 0)}
                </span>
              ) : (
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className="field-input split-amount"
                  aria-label={`Part ${i + 1} amount`}
                  placeholder="0"
                  value={texts[i] ?? (p.amount != null ? String(p.amount) : "")}
                  onChange={(e) => {
                    const clean = sanitizeAmountInput(e.target.value);
                    setTexts({ ...texts, [i]: clean });
                    const n = parseFloat(clean);
                    dispatch({ type: "setAmount", index: i, amount: Number.isFinite(n) ? n : null });
                  }}
                />
              )}
              {parts.length > 2 && (
                <button
                  type="button"
                  className="icon-btn icon-btn--sm icon-btn--plain"
                  aria-label={`Remove part ${i + 1}`}
                  onClick={() => {
                    dispatch({ type: "remove", index: i });
                    setTexts({});
                  }}
                >
                  <Icon name="solar:close-linear" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="btn btn--tinted btn--sm split-add"
        onClick={() => {
          dispatch({ type: "add", total });
          setTexts({});
        }}
      >
        <Icon name="solar:add-circle-linear" />
        Add another part
      </button>
    </>
  );
}

/** User-facing message for the first split problem, or null when it is valid. */
export function splitErrorText(total: number, parts: SplitPartDraft[]): string | null {
  const { issues } = validateSplit(total, parts);
  if (issues.includes("missing_item")) return "Pick a budget item for every part.";
  if (issues.includes("duplicate_item")) return "Each part needs a different budget item.";
  if (issues.includes("bad_amount")) return "Enter an amount for every part.";
  if (issues.includes("remainder_not_positive")) return "The parts add up to more than the total.";
  if (issues.length) return "Add at least two parts.";
  return null;
}

interface SplitPartsProps {
  total: number;
  currency: string;
  merchant: string | null; // header text; null for manual
  items: AllocatePickerItem[];
  categories: AllocateCategory[];
  initialItemId?: string; // pre-fills part 1
  initialLabel?: string;
  isPending: boolean;
  onBack: () => void;
  /** Caller creates the item, then supplies it via `partItemOverride`. */
  onCreateNew?: (categoryId: string, partIndex: number) => void;
  onSubmit: (parts: SplitPartDraft[], label: string | null) => void;
  /** Set a part's item once a create-new flow has produced it. */
  partItemOverride?: { index: number; itemId: string };
}

type View = { kind: "parts" } | { kind: "pick-item"; index: number } | { kind: "pick-category"; index: number };

/**
 * Split view for the SMS allocate sheet. Renders inside the parent's
 * Drawer.Content (no Drawer of its own). Stateful logic lives in
 * `splitPartsReducer`; the rows are `SplitPartRows` (shared with the log sheet).
 */
export function SplitParts({
  total,
  currency,
  merchant,
  items,
  categories,
  initialItemId,
  initialLabel,
  isPending,
  onBack,
  onCreateNew,
  onSubmit,
  partItemOverride,
}: SplitPartsProps) {
  const [state, dispatch] = useReducer(splitPartsReducer, initialItemId, initSplitParts);
  const [view, setView] = useState<View>({ kind: "parts" });
  const [label, setLabel] = useState(initialLabel ?? "");
  const [texts, setTexts] = useState<Record<number, string>>({});

  // Apply a parent-supplied item once (adjust state during render, keyed by identity).
  const [appliedOverride, setAppliedOverride] = useState(partItemOverride);
  if (partItemOverride && partItemOverride !== appliedOverride) {
    setAppliedOverride(partItemOverride);
    dispatch({ type: "setItem", index: partItemOverride.index, itemId: partItemOverride.itemId });
    setView({ kind: "parts" });
  }

  const money = (n: number) => formatCurrency(n, { code: currency });
  const { ok, remainder } = validateSplit(total, state.parts);
  const labelTrimmed = label.trim();

  if (view.kind === "pick-item") {
    const idx = view.index;
    const usedElsewhere = new Set(
      state.parts.filter((_, i) => i !== idx).map((p) => p.budgetItemId).filter(Boolean),
    );
    return (
      <>
        <PickHeader title="Pick an item" onBack={() => setView({ kind: "parts" })} />
        <div className="overflow-y-auto overscroll-contain flex-1 px-4 pb-safe">
          <AllocateItemList
            items={items.filter((i) => !usedElsewhere.has(i.id))}
            chosenId={state.parts[idx]?.budgetItemId ?? ""}
            onChoose={(id) => {
              dispatch({ type: "setItem", index: idx, itemId: id });
              setView({ kind: "parts" });
            }}
            onCreateNew={onCreateNew ? () => setView({ kind: "pick-category", index: idx }) : undefined}
            currency={currency}
            searchable
          />
        </div>
      </>
    );
  }

  if (view.kind === "pick-category") {
    const idx = view.index;
    return (
      <>
        <PickHeader title="Add to which category?" onBack={() => setView({ kind: "pick-item", index: idx })} />
        <div className="overflow-y-auto overscroll-contain flex-1 px-4 py-3 pb-safe">
          <CategoryPickList
            categories={categories}
            onPick={(categoryId) => onCreateNew?.(categoryId, idx)}
            emptyText="No categories yet. Create a budget first, then come back to split this transaction."
          />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="sheet-header shrink-0 px-4">
        <button type="button" className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Back" onClick={onBack}>
          <Icon name="solar:alt-arrow-left-linear" />
        </button>
        <span className="sheet-title min-w-0 truncate">{money(total)}</span>
        {merchant && <span className="chip chip--neutral max-w-[40%] truncate">{merchant}</span>}
      </div>

      <div className="overflow-y-auto overscroll-contain flex-1 px-4 pb-safe">
        <section className="log-split">
          <h3 className="section-caption">Parts</h3>
          <div className="card log-split-card">
            <SplitPartRows
              total={total}
              parts={state.parts}
              dispatch={dispatch}
              items={items}
              texts={texts}
              setTexts={setTexts}
              onPickItem={(i) => setView({ kind: "pick-item", index: i })}
              money={money}
            />
          </div>
          <p className="section-footer">The last part gets whatever is left.</p>
        </section>

        <label className="field mt-4 block">
          <span className="field-label">Name</span>
          <input
            type="text"
            className="field-input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={80}
            placeholder={`e.g. ${merchant ?? "Groceries"}`}
          />
        </label>

        <div className="split-summary">
          <span>Remaining</span>
          <span className={remainder <= 0 ? "is-negative" : undefined}>{money(remainder)}</span>
        </div>

        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!ok || isPending}
            aria-busy={isPending || undefined}
            onClick={() => onSubmit(state.parts, labelTrimmed || null)}
          >
            {isPending ? "Allocating…" : "Allocate split"}
          </button>
          <button type="button" className="btn btn--plain" onClick={onBack}>
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}

function PickHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="sheet-header picker-head shrink-0 px-4">
      <button type="button" className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Back" onClick={onBack}>
        <Icon name="solar:alt-arrow-left-linear" />
      </button>
      <span className="sheet-title">{title}</span>
    </div>
  );
}
