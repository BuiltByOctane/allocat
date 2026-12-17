"use client";

import { useState } from "react";
import { Drawer } from "vaul";
import { hasNumericText, formatCurrency } from "@/lib/number-format";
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
   * "allocate" (default): first-time allocate of a pending txn — offers
   * remember-rule + create-new. "reallocate": move an already-categorized txn —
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
  // Idiomatic "adjust state during render on prop change" — no effect needed.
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
  const labelTrimmed = label.trim();
  const currency = txn?.currency ?? "INR";
  const parsedAmount = parseFloat(amountText);
  const amountValid = hasNumericText(amountText) && parsedAmount > 0;
  const editedAmount =
    amountValid && parsedAmount !== amount ? parsedAmount : undefined;
  const canSplit = !isReallocate && !!onSplit;

  return (
    <Drawer.Root repositionInputs={false}
      open={!!txn}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/50 z-40" />
        <Drawer.Content
          aria-describedby={undefined}
          className="fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-sheet bg-card sheet-3q focus:outline-none"
        >
          {/* Drag handle */}
          <div className="flex justify-center pt-3 pb-1 shrink-0">
            <div className="mx-auto w-9 h-1 bg-border rounded-full" />
          </div>

          {view === "items" ? (
            <>
              {/* Header — editable amount + merchant */}
              <div className="px-5 pt-2 pb-4 border-b border-border shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountText}
                    onChange={(e) => setAmountText(e.target.value)}
                    aria-label="Amount"
                    placeholder={amountLabel}
                    className="figure min-w-0 flex-1 bg-transparent text-[26px] font-bold text-foreground focus:outline-none"
                  />
                  <span className="shrink-0 truncate text-[13px] font-bold text-foreground">
                    {merchant}
                  </span>
                </div>
                {!amountValid && (
                  <p className="mt-1 text-[11px] font-medium text-neg">
                    Enter an amount greater than 0.
                  </p>
                )}
                <Drawer.Title className="mt-3 t-label text-muted-foreground m-0">
                  {isReallocate ? "Move to" : "Allocate to"}
                </Drawer.Title>
                {canSplit && (
                  <button
                    type="button"
                    disabled={!amountValid}
                    onClick={() => setView("split")}
                    className="mt-2 flex items-center gap-1 text-xs font-semibold text-accent-strong disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]">call_split</span>
                    Split this
                  </button>
                )}
              </div>

              {/* Scrollable list */}
              <div className="overflow-y-auto overscroll-contain flex-1 px-4 py-3">
                <AllocateItemList
                  items={items}
                  chosenId={chosenItem}
                  onChoose={setChosenItem}
                  onCreateNew={isReallocate ? undefined : () => setView("pick-category")}
                  currency={currency}
                />
              </div>

              {/* Footer — name + remember + actions */}
              <div className="shrink-0 border-t border-border px-5 pt-3 pb-safe">
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={80}
                  placeholder={`Name this transaction (e.g. ${merchant})`}
                  className="w-full h-[42px] rounded-tile border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent-strong"
                />
                {(!isReallocate || txn?.merchant_normalized) && (
                  <button
                    type="button"
                    onClick={() => setRemember((v) => !v)}
                    className="flex items-center gap-2 w-full py-2 text-left"
                  >
                    <span
                      className={`material-symbols-outlined text-[20px] ${
                        remember ? "text-accent-strong" : "text-muted-foreground"
                      }`}
                      style={{
                        fontVariationSettings: remember ? "'FILL' 1" : "'FILL' 0",
                      }}
                    >
                      {remember ? "check_box" : "check_box_outline_blank"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Remember this merchant for future transactions
                    </span>
                  </button>
                )}
                <div className="flex gap-2 pt-2 pb-3">
                  <button
                    type="button"
                    disabled={!chosenItem || !amountValid || isPending}
                    onClick={() =>
                      onAllocate(
                        chosenItem,
                        remember,
                        labelTrimmed || null,
                        editedAmount,
                      )
                    }
                    className="flex-1 h-[48px] rounded-pill bg-[var(--pill)] text-[var(--pill-foreground)] text-sm font-bold disabled:opacity-40 active:scale-[0.98] transition-all"
                  >
                    {isPending ? (isReallocate ? "Saving…" : "Allocating…") : isReallocate ? "Save" : "Allocate"}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-[48px] rounded-pill bg-muted px-5 text-sm font-semibold text-foreground active:scale-[0.98] transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </>
          ) : view === "split" && canSplit ? (
            <>
              <Drawer.Title className="sr-only">Split transaction</Drawer.Title>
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
              {/* Pick-category header */}
              <div className="px-3 pt-2 pb-3 border-b border-border shrink-0 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setView("items")}
                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted/50 active:bg-muted transition-colors shrink-0"
                  aria-label="Back"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    arrow_back
                  </span>
                </button>
                <Drawer.Title className="t-label text-muted-foreground m-0">
                  Add to which category?
                </Drawer.Title>
              </div>

              {/* Category list */}
              <div className="overflow-y-auto overscroll-contain flex-1 px-4 py-3 pb-safe">
                <CategoryPickList
                  categories={categories}
                  onPick={onCreateNew}
                  emptyText="No categories yet. Create a budget first, then come back to add this transaction."
                />
                <div className="h-6" />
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
}

/** Item tile: the item's emoji, else a Solar glyph for its category. */
export function ItemTile({
  item,
  className = "",
}: {
  item: Pick<AllocatePickerItem, "emoji" | "icon" | "categoryName">;
  className?: string;
}) {
  if (item.emoji) {
    return (
      <span className={`row-icon row-icon--tint item-emoji ${className}`.trim()} aria-hidden>
        {item.emoji}
      </span>
    );
  }
  return (
    <span className={`row-icon row-icon--tint ${className}`.trim()} aria-hidden>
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

      {/* Create-new — for spends not in the budget yet */}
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

      <ul className="list picker-items">
        {shown.length === 0 ? (
          <li className="picker-empty">
            {needle
              ? "No items match your search."
              : (emptyText ?? `No budget items this month yet.${onCreateNew ? " Create one above." : ""}`)}
          </li>
        ) : (
          shown.map((it) => {
            const isSelected = it.id === chosenId;
            // No hint for an item with nothing planned — "0 left" reads as spent out.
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
