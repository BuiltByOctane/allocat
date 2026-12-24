"use client";

import type { KeyboardEvent, ReactNode, Ref } from "react";
import { NavAction } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { SwipeRow } from "@/components/budget/SwipeRow";
import type { categoryPaint } from "@/components/budget/CategoryRing";
import type { categoryIcon } from "@/lib/icons/categoryIcon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { fitFontSize } from "@/lib/utils/fitText";

type Paint = ReturnType<typeof categoryPaint>;
type Glyph = ReturnType<typeof categoryIcon>;

const blurOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === "Enter") e.currentTarget.blur();
};

/** The number the whole screen is about, and the budget it is taken from. */
export function EditHero({
  left,
  totalText,
  total,
  editingTotal,
  error,
  figureRef,
  children,
  onEditTotal,
  onTotalText,
  onTotalBlur,
}: {
  left: number;
  totalText: string;
  total: number;
  editingTotal: boolean;
  error: string | null;
  figureRef: Ref<HTMLParagraphElement>;
  /** Extra line under the budget ("Copied from December"). */
  children?: ReactNode;
  onEditTotal: () => void;
  onTotalText: (text: string) => void;
  onTotalBlur: () => void;
}) {
  const fmt = useFormatCurrency();
  const figure = fmt(Math.abs(left));
  return (
    <section className={`edit-hero${left < 0 ? " is-over" : ""}`}>
      <p className="edit-hero-label">{left < 0 ? "Over budget by" : "Left to assign"}</p>
      <p ref={figureRef} className="edit-hero-figure" style={{ fontSize: fitFontSize(figure, 48, 24, 11) }}>
        {figure}
      </p>
      <div className="edit-hero-budget">
        <span>of</span>
        {editingTotal ? (
          <input
            className="edit-hero-input"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
            placeholder="0"
            aria-label="Budget"
            size={Math.max(4, totalText.length)}
            value={totalText}
            onChange={(e) => onTotalText(e.target.value)}
            onBlur={onTotalBlur}
            onKeyDown={blurOnEnter}
          />
        ) : (
          <button type="button" className="edit-hero-total" aria-label={`Change budget, ${fmt(total)}`} onClick={onEditTotal}>
            <b>{fmt(total)}</b> <span>budget</span>
            <Icon name="solar:pen-2-linear" />
          </button>
        )}
      </div>
      {children}
      {error && (
        <p className="edit-hero-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** Stays at the top once the hero has scrolled away. */
export function PinnedLine({ left, onDone }: { left: number; onDone: () => void }) {
  const fmt = useFormatCurrency();
  return (
    <div className={`edit-pin${left < 0 ? " is-over" : ""}`}>
      <span>{left < 0 ? "Over budget by" : "Left to assign"}</span>
      <b>{fmt(Math.abs(left))}</b>
      <NavAction bold onClick={onDone}>
        Done
      </NavAction>
    </div>
  );
}

export function CategoryTiles({
  tiles,
  selected,
  onSelect,
}: {
  tiles: { key: string; name: string; glyph: Glyph; paint: Paint; total: number }[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const fmt = useFormatCurrency();
  return (
    <div className="edit-tiles" role="group" aria-label="Category to edit">
      {tiles.map((tile) => {
        const total = fmt(tile.total);
        return (
          <button
            key={tile.key}
            type="button"
            className={`edit-tile ${tile.paint.className}`}
            style={tile.paint.style}
            aria-pressed={tile.key === selected}
            aria-label={`${tile.name}, ${total}`}
            onClick={() => onSelect(tile.key)}
          >
            <span className="row-icon">
              <Icon name={tile.glyph} />
            </span>
            <span className="edit-tile-name">{tile.name}</span>
            <span
              className={`edit-tile-total${tile.total === 0 ? " is-zero" : ""}`}
              style={{ fontSize: fitFontSize(total, 15, 9, 8) }}
            >
              {total}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TotalRow({
  name,
  text,
  raisedBy,
  disabled,
  onFocus,
  onText,
  onBlur,
}: {
  name: string;
  text: string;
  /** Above 0: the typed total was raised by this much to fit the items. */
  raisedBy: number;
  disabled: boolean;
  onFocus: () => void;
  onText: (text: string) => void;
  onBlur: () => void;
}) {
  const fmt = useFormatCurrency();
  return (
    <li>
      <label className="edit-row edit-row--total">
        <span className="edit-row-name">{name} total</span>
        <span role="status" className="edit-raised-slot">
          {raisedBy > 0 && (
            <span className="edit-raised">
              <span aria-hidden>+{fmt(raisedBy)}</span>
              <span className="visually-hidden">Total raised by {fmt(raisedBy)} to fit items</span>
            </span>
          )}
        </span>
        <input
          className="budget-amount-input"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          aria-label={`${name} total`}
          disabled={disabled}
          value={text}
          onFocus={onFocus}
          onChange={(e) => onText(e.target.value)}
          onBlur={onBlur}
          onKeyDown={blurOnEnter}
        />
      </label>
    </li>
  );
}

interface RowFrame {
  id: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
}

export function ItemEditRow({
  id,
  name,
  hint,
  amount,
  open,
  onOpenChange,
  onDelete,
  onMinus,
  onAmount,
  onAmountBlur,
}: RowFrame & {
  name: string;
  hint?: string;
  amount: string;
  onMinus: () => void;
  onAmount: (text: string) => void;
  onAmountBlur: () => void;
}) {
  return (
    <SwipeRow open={open} onOpenChange={onOpenChange} onDelete={onDelete} deleteLabel={`Delete ${name}`}>
      <div className="edit-row">
        <button type="button" className="edit-minus" aria-label={`Delete ${name}`} aria-expanded={open} onClick={onMinus}>
          <Icon name="solar:minus-circle-bold" />
        </button>
        <label className="edit-row-label" htmlFor={`amount-${id}`}>
          <span className="edit-row-name">{name}</span>
          {hint && <span className="edit-row-hint">{hint}</span>}
        </label>
        <input
          id={`amount-${id}`}
          className="budget-amount-input"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          aria-label={`${name} planned amount`}
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
          onBlur={onAmountBlur}
          onKeyDown={blurOnEnter}
        />
      </div>
    </SwipeRow>
  );
}

/** A row being added. Saved when focus leaves it with a name filled in. */
export function DraftEditRow({
  id,
  name,
  amount,
  saving,
  suggested,
  open,
  onOpenChange,
  onDelete,
  onName,
  onAmount,
  onLeave,
}: RowFrame & {
  name: string;
  amount: string;
  saving: boolean;
  /** The name came from a suggestion: start at the amount. */
  suggested: boolean;
  onName: (name: string) => void;
  onAmount: (text: string) => void;
  onLeave: () => void;
}) {
  return (
    <SwipeRow
      open={open}
      onOpenChange={onOpenChange}
      onDelete={onDelete}
      deleteLabel="Discard new item"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onLeave();
      }}
    >
      <div className="edit-row">
        <button
          type="button"
          className="edit-minus"
          aria-label="Discard new item"
          disabled={saving}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onDelete}
        >
          <Icon name="solar:minus-circle-bold" />
        </button>
        <input
          className="budget-name-input"
          // Focused in the same tap, or iOS does not open the keyboard.
          autoFocus={!suggested}
          placeholder="Item name"
          maxLength={40}
          aria-label="New item name"
          autoComplete="off"
          enterKeyHint="next"
          readOnly={saving}
          value={name}
          onChange={(e) => onName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") document.getElementById(`${id}-amount`)?.focus();
          }}
        />
        <input
          id={`${id}-amount`}
          className="budget-amount-input"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          aria-label="New item planned amount"
          autoFocus={suggested}
          readOnly={saving}
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
          onKeyDown={blurOnEnter}
        />
      </div>
    </SwipeRow>
  );
}
