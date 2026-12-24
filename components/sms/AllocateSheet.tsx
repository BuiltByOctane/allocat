"use client";

import { useState, type CSSProperties } from "react";
import { Drawer } from "vaul";
import { hasNumericText, formatCurrency, formatCurrencyParts } from "@/lib/number-format";
import { sanitizeAmountInput } from "@/lib/utils/amountInput";
import { fitFontSize } from "@/lib/utils/fitText";
import { describeMerchant } from "@/lib/sms/display";
import { Switch } from "@/components/kit";
import type { SmsTransactionRow } from "@/lib/db";
import type { SplitPartDraft } from "@/lib/sms/split";
import { SplitParts } from "@/components/sms/SplitParts";
import { Icon } from "@/components/ui/Icon";
import { categoryIcon } from "@/lib/icons/categoryIcon";

export interface AllocatePickerItem {
  id: string;
  /** Owning category (lets a sheet limit the choice to one category). */
  categoryId?: string;
  itemName: string;
  categoryName: string;
  /** Category icon (fallback glyph). */
  icon?: string | null;
  /** Item's own display emoji (preferred glyph). */
  emoji?: string | null;
  /** Planned + actual for the "<amount> left" hint (optional). */
  planned?: number;
  actual?: number;
}

export interface AllocateCategory {
  id: string;
  name: string;
  icon?: string | null;
}

interface AllocateSheetProps {
  /** Open when non-null. The transaction being allocated. */
  txn: SmsTransactionRow | null;
  /** Pre-formatted amount for the header (parent owns currency formatting). */
  amountLabel: string;
  /** Raw numeric amount, seeds the editable amount field. */
  amount: number | null;
  items: AllocatePickerItem[];
  categories: AllocateCategory[];
  onAllocate: (
    budgetItemId: string,
    remember: boolean,
    label?: string | null,
    amount?: number,
  ) => void;
  onCreateNew: (categoryId: string) => void;
  onClose: () => void;
  isPending: boolean;
  /**
   * "allocate" (default): first-time allocate of a pending txn - offers
   * remember-rule + create-new. "reallocate": move an already-categorized txn -
   * existing items only.
   */
  mode?: "allocate" | "reallocate";
  /**
   * Starting state of the remember checkbox each time a txn opens (default
   * true). The Edit sheet passes whether the merchant is already remembered,
   * so unticking it there forgets the merchant.
   */
  initialRemember?: boolean;
  /**
   * Allocate-mode only: shows "Split this" and submits a split of the edited
   * amount. Hidden when absent (and always in reallocate mode).
   */
  onSplit?: (parts: SplitPartDraft[], label: string | null, total: number) => void;
  /** Create-new inside the split view; the parent answers via `splitItemOverride`. */
  onSplitCreateNew?: (categoryId: string, partIndex: number) => void;
  /** Keep in parent state (stable identity); set once per created item. */
  splitItemOverride?: { index: number; itemId: string };
}

type View = "items" | "pick-category" | "split";

/** The currency's own symbol ("₹", "$", "€") for the amount field. */
function currencySymbol(code: string): string {
  return formatCurrencyParts(0, { code }).find((p) => p.type === "currency")?.value ?? code;
}

/**
 * v2 allocate sheet (transactions.html "Allocate to"): editable amount over
 * the merchant, the item list (search + create new), an optional name,
 * remember-merchant and split. Splitting and the create-new category pick are
 * sub-views of the same sheet.
 */
export function AllocateSheet({
  txn,
  amountLabel,
  amount,
  items,
  categories,
  onAllocate,
  onCreateNew,
  onClose,
  isPending,
  mode = "allocate",
  initialRemember = true,
  onSplit,
  onSplitCreateNew,
  splitItemOverride,
}: AllocateSheetProps) {
  const isReallocate = mode === "reallocate";
  const [view, setView] = useState<View>("items");
  const [chosenItem, setChosenItem] = useState("");
  const [remember, setRemember] = useState(initialRemember);
  const [label, setLabel] = useState("");
  // Editable spend amount (seeded from the parsed amount). Kept as a string so
  // the field can be cleared/typed; parsed back to a number on Allocate.
  const [amountText, setAmountText] = useState("");

  // Reset to a clean state every time a new transaction opens the sheet.
  // Idiomatic "adjust state during render on prop change" - no effect needed.
  const [prevId, setPrevId] = useState<string | null>(null);
  const txnId = txn?.id ?? null;
  if (txnId !== prevId) {
    setPrevId(txnId);
    if (txnId) {
      setView("items");
      setChosenItem(txn?.budget_item_id ?? "");
      setRemember(initialRemember);
      setLabel(txn?.label ?? "");
      setAmountText(amount != null ? String(amount) : "");
    }
  }

  const merchant = txn?.merchant_raw ?? "Unknown merchant";
  const merchantName = describeMerchant(txn?.merchant_raw).name;
  const labelTrimmed = label.trim();
  const currency = txn?.currency ?? "INR";
  const parsedAmount = parseFloat(amountText);
  const amountValid = hasNumericText(amountText) && parsedAmount > 0;
  const editedAmount =
    amountValid && parsedAmount !== amount ? parsedAmount : undefined;
  const canSplit = !isReallocate && !!onSplit;
  const amountFont = fitFontSize(amountText || amountLabel || "0", 28, 18, 10);

  const closeBtn = (
    <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
      <Icon name="solar:close-linear" />
    </Drawer.Close>
  );

  return (
    <Drawer.Root
      repositionInputs={false}
      open={!!txn}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content aria-describedby={undefined} className="sheet allocate-sheet">
          <div className="sheet-handle" aria-hidden />

          {view === "items" ? (
            <>
              <header className="sheet-header">
                <Drawer.Title className="sheet-title">{isReallocate ? "Move to" : "Allocate to"}</Drawer.Title>
                {closeBtn}
              </header>

              <div className="allocate-summary">
                <div className="allocate-summary-main">
                  <label className="allocate-amount">
                    <span className="visually-hidden">Amount</span>
                    <span className="allocate-amount-symbol">{currencySymbol(currency)}</span>
                    <input
                      className="allocate-amount-input"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={amountText}
                      onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value))}
                      placeholder="0"
                      style={{ fontSize: amountFont, lineHeight: `${Math.round(amountFont * 1.2)}px` }}
                    />
                  </label>
                  <p className="allocate-merchant">{merchantName}</p>
                  {!amountValid && <p className="sheet-error">Enter an amount greater than 0.</p>}
                </div>
                {(!isReallocate || txn?.merchant_normalized) && (
                  <label className="allocate-remember">
                    <span className="allocate-remember-label">Remember</span>
                    <Switch checked={remember} onChange={setRemember} label="Remember this merchant for its future spends" />
                  </label>
                )}
              </div>

              <div className="allocate-items">
                <AllocateItemList
                  items={items}
                  chosenId={chosenItem}
                  onChoose={setChosenItem}
                  onCreateNew={isReallocate ? undefined : () => setView("pick-category")}
                  currency={currency}
                  searchable={items.length > 6}
                />
              </div>

              {canSplit && (
                <ul className="list allocate-opts">
                  <li>
                    <button
                      type="button"
                      className="row"
                      disabled={!amountValid}
                      onClick={() => setView("split")}
                    >
                      <span className="row-icon tone-indigo">
                        <Icon name="solar:routing-2-bold" />
                      </span>
                      <span className="row-body">
                        <span className="row-title">Split this</span>
                        <span className="row-subtitle">Spread one payment across items</span>
                      </span>
                      <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                    </button>
                  </li>
                </ul>
              )}

              <label className="field allocate-name">
                <span className="field-label">
                  Name this transaction <span>Optional</span>
                </span>
                <input
                  className="field-input"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={80}
                  autoComplete="off"
                  placeholder={`e.g. ${merchantName}`}
                />
              </label>

              <div className="sheet-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!chosenItem || !amountValid || isPending}
                  aria-busy={isPending || undefined}
                  onClick={() => onAllocate(chosenItem, remember, labelTrimmed || null, editedAmount)}
                >
                  {isPending ? (isReallocate ? "Saving…" : "Allocating…") : isReallocate ? "Save" : "Allocate"}
                </button>
              </div>
            </>
          ) : view === "split" && canSplit ? (
            <>
              <Drawer.Title className="visually-hidden">Split transaction</Drawer.Title>
              <SplitParts
                total={parsedAmount}
                currency={currency}
                merchant={merchant}
                items={items}
                categories={categories}
                initialItemId={chosenItem || undefined}
                initialLabel={label}
                isPending={isPending}
                onBack={() => setView("items")}
                onCreateNew={onSplitCreateNew}
                onSubmit={(parts, splitLabel) => onSplit?.(parts, splitLabel, parsedAmount)}
                partItemOverride={splitItemOverride}
              />
            </>
          ) : (
            <>
              <header className="sheet-header picker-head">
                <button
                  type="button"
                  className="icon-btn icon-btn--sm icon-btn--plain"
                  aria-label="Back"
                  onClick={() => setView("items")}
                >
                  <Icon name="solar:alt-arrow-left-linear" />
                </button>
                <Drawer.Title className="sheet-title">Add to which category?</Drawer.Title>
                {closeBtn}
              </header>
              <div className="mt-3">
                <CategoryPickList
                  categories={categories}
                  onPick={onCreateNew}
                  emptyText="No categories yet. Create a budget first, then come back to add this transaction."
                />
              </div>
            </>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

interface AllocateItemListProps {
  items: AllocatePickerItem[];
  chosenId: string;
  onChoose: (id: string) => void;
  /** Shows the "Create new item" row when set. */
  onCreateNew?: () => void;
  currency: string;
  /** Shows an iOS search field above the list. */
  searchable?: boolean;
  /** Text when there are no items at all. */
  emptyText?: string;
  /** The picker fills its sheet: search and create stay put, only the items scroll. */
  fill?: boolean;
}

/** Item tile: the item's emoji, else a Solar glyph for its category. */
export function ItemTile({
  item,
  className = "",
  style,
}: {
  item: Pick<AllocatePickerItem, "emoji" | "icon" | "categoryName">;
  className?: string;
  style?: CSSProperties;
}) {
  if (item.emoji) {
    return (
      <span className={`row-icon row-icon--tint item-emoji ${className}`.trim()} style={style} aria-hidden>
        {item.emoji}
      </span>
    );
  }
  return (
    <span className={`row-icon row-icon--tint ${className}`.trim()} style={style} aria-hidden>
      <Icon name={categoryIcon(item.icon, item.categoryName)} />
    </span>
  );
}

/** A "choose item" button styled like a field: tile + name + chevron. */
export function ItemField({
  item,
  onClick,
  label,
  className = "",
}: {
  item: AllocatePickerItem | undefined;
  onClick: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`item-field ${item ? "" : "is-empty"} ${className}`.trim()}
      aria-label={label}
      onClick={onClick}
    >
      {item && <ItemTile item={item} />}
      <span className="item-field-name">{item ? item.itemName : "Choose item"}</span>
      <Icon name="solar:alt-arrow-right-linear" />
    </button>
  );
}

/** Existing budget items (+ optional create-new row) for an allocate picker. */
export function AllocateItemList({
  items,
  chosenId,
  onChoose,
  onCreateNew,
  currency,
  searchable = false,
  emptyText,
  fill = false,
}: AllocateItemListProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle ? items.filter((it) => it.itemName.toLowerCase().includes(needle)) : items;

  return (
    <>
      {searchable && (
        <label className="picker-search">
          <Icon name="solar:magnifier-linear" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items"
            autoComplete="off"
            aria-label="Search items"
          />
        </label>
      )}

      {/* Create-new - for spends not in the budget yet */}
      {onCreateNew && (
        <ul className="list">
          <li>
            <button type="button" className="row picker-create" onClick={onCreateNew}>
              <span className="row-icon tone-blue">
                <Icon name="solar:add-circle-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Create new item</span>
                <span className="row-subtitle">Not in your budget? Add it here.</span>
              </span>
            </button>
          </li>
        </ul>
      )}

      <ul className={`list picker-items${fill ? " sheet-fill" : ""}`}>
        {shown.length === 0 ? (
          <li className="picker-empty">
            {needle
              ? "No items match your search."
              : (emptyText ?? `No budget items this month yet.${onCreateNew ? " Create one above." : ""}`)}
          </li>
        ) : (
          shown.map((it) => {
            const isSelected = it.id === chosenId;
            // No hint for an item with nothing planned - "0 left" reads as spent out.
            const left =
              it.planned != null && it.actual != null && it.planned > 0 ? it.planned - it.actual : null;
            const fmt = (n: number) => formatCurrency(n, { code: currency, maximumFractionDigits: 0, minimumFractionDigits: 0 });
            return (
              <li key={it.id}>
                <button
                  type="button"
                  className="row"
                  aria-pressed={isSelected}
                  onClick={() => onChoose(it.id)}
                >
                  <ItemTile item={it} />
                  <span className="row-body">
                    <span className="row-title">{it.itemName}</span>
                    <span className={`row-subtitle ${left != null && left < 0 ? "is-over" : ""}`}>
                      {it.categoryName}
                      {left != null && (left < 0 ? ` · ${fmt(-left)} over` : ` · ${fmt(left)} left`)}
                    </span>
                  </span>
                  {isSelected && <Icon name="solar:check-circle-bold" className="picker-check" />}
                </button>
              </li>
            );
          })
        )}
      </ul>
    </>
  );
}

interface CategoryPickListProps {
  categories: AllocateCategory[];
  onPick: (categoryId: string) => void;
  emptyText: string;
}

/** Category list for the create-new-item branch of an allocate picker. */
export function CategoryPickList({ categories, onPick, emptyText }: CategoryPickListProps) {
  if (categories.length === 0) {
    return <p className="picker-empty">{emptyText}</p>;
  }
  return (
    <ul className="list">
      {categories.map((cat) => (
        <li key={cat.id}>
          <button type="button" className="row" onClick={() => onPick(cat.id)}>
            <span className="row-icon row-icon--tint" aria-hidden>
              <Icon name={categoryIcon(cat.icon, cat.name)} />
            </span>
            <span className="row-body">
              <span className="row-title">{cat.name}</span>
            </span>
            <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
          </button>
        </li>
      ))}
    </ul>
  );
}
