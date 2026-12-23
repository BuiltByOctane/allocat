"use client";

import { useRef, useState } from "react";
import { Drawer } from "vaul";
import { useQueryClient } from "@tanstack/react-query";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { Icon } from "@/components/ui/Icon";
import { Meter } from "@/components/kit";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useQuickLogSpend } from "@/lib/hooks/useDashboard";
import { useAddBudgetItem } from "@/lib/hooks/useBudget";
import { useSplitTransaction } from "@/lib/hooks/useSplitTransaction";
import {
  initSplitParts,
  splitPartsReducer,
  type SplitPartDraft,
  type SplitPartsAction,
  type SplitPartsState,
} from "@/lib/sms/split";
import { SplitPartRows, splitErrorText } from "@/components/sms/SplitParts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import {
  ALLOCATE_PICKER_KEY,
  useAllocatePicker,
  useLinkTargets,
} from "@/lib/hooks/useAllocatePicker";
import { hasNumericText } from "@/lib/number-format";
import { sanitizeAmountInput } from "@/lib/utils/amountInput";
import { fitFontSize } from "@/lib/utils/fitText";
import {
  AllocateItemList,
  CategoryPickList,
  ItemField,
  ItemTile,
} from "@/components/sms/AllocateSheet";
import { ItemDetailSheet, NEW_ITEM_ID } from "@/components/budget/ItemDetailSheet";

interface SpendResult {
  itemName: string;
  remaining: number;
  planned: number;
  actual: number;
}

/**
 * One form (v2 log sheet): amount → item (chips, or the picker view; create a
 * new one through the full item editor) → optional split + note → Log spend.
 * "done" confirms with the item's budget status. A manual spend has nothing to
 * learn from, so there is no merchant / remember-rule here.
 */
type View = "form" | "pick" | "category" | "done";

interface ManualSpendSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Seeds the amount on open (e.g. from the Web Share Target). */
  initialAmount?: number | null;
  /** Seeds the transaction name on open. */
  initialLabel?: string | null;
  /** Limits the item choice to this category (Home category tiles). */
  initialCategoryId?: string | null;
  /** Budget left this cycle - shows the "left after this" hint when given. */
  budgetLeft?: number | null;
}

const LABEL_MAX = 80;
const QUICK_CHIPS = 6;

function AllocationStatus({ result, fmt }: { result: SpendResult; fmt: (n: number) => string }) {
  const { remaining, planned, itemName } = result;
  const pct = planned > 0 ? (remaining / planned) * 100 : 0;
  const isOver = remaining < 0;
  const isCritical = !isOver && pct <= 10;
  const isWarning = !isOver && pct > 10 && pct <= 30;
  const barPct = planned > 0 ? Math.min(100, Math.max(0, (remaining / planned) * 100)) : 0;
  const statusLabel = isOver ? "Over budget" : isCritical ? "Almost empty" : isWarning ? "Running low" : "Logged";

  return (
    <div className={`card log-status${isOver ? " is-over" : isCritical ? " is-low" : ""}`}>
      <div className="log-status-head">
        <span className="card-title">{statusLabel}</span>
        <span>{isOver ? `Over by ${fmt(Math.abs(remaining))}` : `${fmt(remaining)} left`}</span>
      </div>
      <p className="card-text">
        {itemName} · {fmt(result.actual)} of {fmt(planned)}
      </p>
      <Meter
        value={barPct / 100}
        color={isOver || isCritical ? "var(--danger)" : isWarning ? "var(--warning)" : "var(--positive)"}
      />
    </div>
  );
}

export function ManualSpendSheet({
  open,
  onOpenChange,
  initialAmount = null,
  initialLabel = null,
  initialCategoryId = null,
  budgetLeft = null,
}: ManualSpendSheetProps) {
  const qc = useQueryClient();
  const haptic = useHaptic();
  const { code: currency } = useCurrency();
  const fmt = useFormatCurrency();
  const { data: pickerData } = useAllocatePicker(open);
  const linkTargets = useLinkTargets();
  const spend = useQuickLogSpend();
  const addItem = useAddBudgetItem();
  const split = useSplitTransaction();
  const { period } = useCurrentPeriod();

  const [view, setView] = useState<View>("form");
  // Which field the picker fills: null = the single item, n = split part n.
  const [pickFor, setPickFor] = useState<number | null>(null);
  const [amountText, setAmountText] = useState("");
  const [chosenItem, setChosenItem] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SpendResult | null>(null);
  const [splitting, setSplitting] = useState(false);
  const [splitState, setSplitState] = useState<SplitPartsState>(() => initSplitParts());
  const [splitTexts, setSplitTexts] = useState<Record<number, string>>({});
  // Category of the item being created; the item editor is open while set.
  const [createCategoryId, setCreateCategoryId] = useState<string | null>(null);
  // Split part the item editor is creating for (null ⇒ the single item).
  const [createPartIndex, setCreatePartIndex] = useState<number | null>(null);
  // Number of items the logged spend was split across (done view).
  const [splitCount, setSplitCount] = useState<number | null>(null);
  // Retry-safety: an item created in this editor session is reused if the
  // editor's save is retried, so a retry never inserts a duplicate budget item.
  const createdItemRef = useRef<{ categoryId: string; itemId: string } | null>(null);
  // isPending only flips on the next render, so a fast double tap could log the
  // same spend twice. Guard synchronously.
  const loggingRef = useRef(false);

  function resetForm(amount: string, nextLabel: string) {
    setView("form");
    setPickFor(null);
    setAmountText(amount);
    setChosenItem("");
    setLabel(nextLabel);
    setError(null);
    setResult(null);
    setSplitting(false);
    setSplitState(initSplitParts());
    setSplitTexts({});
    setCreateCategoryId(null);
    setCreatePartIndex(null);
    setSplitCount(null);
  }

  // Fresh flow on every open - "adjust state during render on prop change".
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      resetForm(
        initialAmount != null && initialAmount > 0 ? sanitizeAmountInput(String(initialAmount)) : "",
        (initialLabel ?? "").trim().slice(0, LABEL_MAX),
      );
    }
  }

  const parsedAmount = parseFloat(amountText);
  const amountValid = hasNumericText(amountText) && parsedAmount > 0;
  const splitTotal = amountValid ? parsedAmount : 0;
  const labelTrimmed = label.trim();
  const items = pickerData?.items ?? [];
  const categories = pickerData?.categories ?? [];
  const categoryName = initialCategoryId ? (pickerData?.metaById[initialCategoryId]?.name ?? null) : null;
  // A category tile limits every item choice to that category's items.
  const choosable = initialCategoryId ? items.filter((i) => i.categoryId === initialCategoryId) : items;
  const chipItems = initialCategoryId
    ? choosable
    : [...items].sort((a, b) => (b.actual ?? 0) - (a.actual ?? 0)).slice(0, QUICK_CHIPS);
  const chosen = items.find((i) => i.id === chosenItem);

  const dispatchSplit = (action: SplitPartsAction) => setSplitState((s) => splitPartsReducer(s, action));

  function chooseItem(id: string) {
    setChosenItem(id);
    setError(null);
    haptic.selection();
  }

  function openPicker(part: number | null) {
    setError(null);
    setPickFor(part);
    setView("pick");
  }

  function onPicked(id: string) {
    if (pickFor === null) chooseItem(id);
    else dispatchSplit({ type: "setItem", index: pickFor, itemId: id });
    setView("form");
  }

  function startCreate(categoryId: string) {
    createdItemRef.current = null;
    setCreatePartIndex(pickFor);
    setCreateCategoryId(categoryId);
  }

  function toggleSplit() {
    if (!splitting) {
      setSplitState(initSplitParts(chosenItem || undefined));
      setSplitTexts({});
    }
    setSplitting(!splitting);
    setError(null);
    haptic.selection();
  }

  function startOver() {
    resetForm("", "");
  }

  async function handleLog() {
    if (!chosenItem || !amountValid || loggingRef.current) return;
    loggingRef.current = true;
    setError(null);
    try {
      const { result: res } = await spend.mutateAsync({
        itemId: chosenItem,
        amount: parsedAmount,
        label: labelTrimmed || null,
      });
      qc.invalidateQueries({ queryKey: ALLOCATE_PICKER_KEY });
      haptic.success();
      setResult(res);
      setView("done");
    } catch (err) {
      console.error("[ManualSpendSheet] log failed:", err);
      haptic.heavy();
      setError("Couldn't log this spend. Try again.");
    } finally {
      loggingRef.current = false;
    }
  }

  async function handleSplit(parts: SplitPartDraft[], splitLabel: string | null) {
    if (!amountValid || loggingRef.current) return;
    loggingRef.current = true;
    setError(null);
    try {
      await split.mutateAsync({
        sourceTxnId: null,
        total: parsedAmount,
        label: splitLabel,
        parts,
      });
      haptic.success();
      setResult(null);
      setSplitCount(parts.length);
      setView("done");
    } catch (err) {
      console.error("[ManualSpendSheet] split failed:", err);
      haptic.heavy();
      setError("Couldn't log this split. Try again.");
    } finally {
      loggingRef.current = false;
    }
  }

  function submit() {
    if (!amountValid) {
      setError("Enter an amount greater than 0.");
      haptic.light();
      return;
    }
    if (splitting) {
      const problem = splitErrorText(parsedAmount, splitState.parts);
      if (problem) {
        setError(problem);
        haptic.light();
        return;
      }
      void handleSplit(splitState.parts, labelTrimmed || null);
      return;
    }
    if (!chosenItem) {
      setError("Pick a budget item.");
      haptic.light();
      return;
    }
    void handleLog();
  }

  // Create the item, then select it (or, for a split part, put it on that
  // part). Thrown errors surface in the item editor, which stays open for a retry.
  async function handleCreateItem(data: {
    name: string;
    emoji?: string | null;
    planned_amount: number;
    link_type?: "asset" | "debt" | null;
    link_id?: string | null;
  }) {
    if (!createCategoryId) return;
    const link = data.link_type && data.link_id ? { link_type: data.link_type, link_id: data.link_id } : null;

    const memo = createdItemRef.current;
    let itemId: string;
    if (memo && memo.categoryId === createCategoryId) {
      itemId = memo.itemId;
    } else {
      const created = await addItem.mutateAsync({
        categoryId: createCategoryId,
        name: data.name,
        emoji: data.emoji ?? null,
        planned: data.planned_amount,
        link,
        month: period.month,
        year: period.year,
      });
      itemId = created.id;
      createdItemRef.current = { categoryId: createCategoryId, itemId };
    }

    if (createPartIndex !== null) dispatchSplit({ type: "setItem", index: createPartIndex, itemId });
    else setChosenItem(itemId);
    qc.invalidateQueries({ queryKey: ALLOCATE_PICKER_KEY });
    createdItemRef.current = null;
  }

  const createMeta = createCategoryId ? pickerData?.metaById[createCategoryId] : undefined;
  const leftAfter = budgetLeft != null ? budgetLeft - (amountValid ? parsedAmount : 0) : null;
  const amountFont = fitFontSize(amountText || "0", 56, 28, 7);

  // Items the picker may offer for the field it fills.
  const pickerItems =
    pickFor === null
      ? choosable
      : choosable.filter(
          (i) => !splitState.parts.some((p, idx) => idx !== pickFor && p.budgetItemId === i.id),
        );
  const pickerChosen = pickFor === null ? chosenItem : (splitState.parts[pickFor]?.budgetItemId ?? "");

  const closeBtn = (
    <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
      <Icon name="solar:close-linear" />
    </Drawer.Close>
  );
  const backBtn = (to: View) => (
    <button
      type="button"
      className="icon-btn icon-btn--sm icon-btn--plain"
      aria-label="Back"
      onClick={() => setView(to)}
    >
      <Icon name="solar:alt-arrow-left-linear" />
    </button>
  );

  return (
    <>
      <Drawer.Root
        repositionInputs={false}
        // The item editor is its own sheet; this one steps aside while it is
        // open. All form state (split parts included) lives above the Drawer,
        // so nothing typed so far is lost.
        open={open && !createCategoryId}
        onOpenChange={(next) => {
          if (!next) onOpenChange(false);
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="sheet-backdrop" />
          <Drawer.Content aria-describedby={undefined} className="sheet log-sheet">
            <div className="sheet-handle" aria-hidden />

            {view === "form" && (
              <>
                <header className="sheet-header">
                  <Drawer.Title className="sheet-title">Log a spend</Drawer.Title>
                  {categoryName && <span className="chip chip--brand log-category">{categoryName}</span>}
                  {closeBtn}
                </header>

                <form
                  className="log-form"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <label className="log-amount">
                    <span className="visually-hidden">Amount spent</span>
                    <CurrencySymbol className="log-amount-symbol" />
                    <input
                      className="log-amount-input"
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      autoFocus
                      placeholder="0"
                      value={amountText}
                      style={{ fontSize: amountFont, lineHeight: `${Math.round(amountFont * 1.15)}px` }}
                      onChange={(e) => {
                        setAmountText(sanitizeAmountInput(e.target.value));
                        setError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        if (!amountValid) {
                          setError("Enter an amount greater than 0.");
                          haptic.light();
                          return;
                        }
                        setError(null);
                        // "Next" moves on to choosing the item instead of submitting.
                        if (!splitting && !chosenItem) {
                          e.currentTarget.blur();
                          openPicker(null);
                        } else {
                          submit();
                        }
                      }}
                    />
                  </label>
                  {leftAfter != null && (
                    <p className="log-hint">
                      {leftAfter < 0
                        ? `${fmt(Math.abs(leftAfter))} over this cycle after this`
                        : `${fmt(leftAfter)} left this cycle after this`}
                    </p>
                  )}

                  {!splitting && chipItems.length > 0 && (
                    <div className="item-chips" role="group" aria-label="Quick pick an item">
                      {chipItems.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          className="item-chip"
                          aria-pressed={it.id === chosenItem}
                          onClick={() => chooseItem(it.id)}
                        >
                          <ItemTile item={it} className="item-chip-tile" />
                          <span>{it.itemName}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <ul className="list log-rows">
                    {!splitting && (
                      <li>
                        <ItemField
                          item={chosen}
                          label="Budget item"
                          className="log-item"
                          onClick={() => openPicker(null)}
                        />
                      </li>
                    )}
                    <li>
                      <button type="button" className="row log-row" onClick={toggleSplit}>
                        <span className="row-icon tone-indigo">
                          <Icon name="solar:routing-2-bold" />
                        </span>
                        <span className="row-body">
                          <span className="row-title">{splitting ? "Don't split" : "Split this"}</span>
                          {!splitting && <span className="row-subtitle">Spread one payment across items</span>}
                        </span>
                        <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                      </button>
                    </li>
                    <li>
                      <label className="row log-row">
                        <span className="row-icon tone-gray">
                          <Icon name="solar:pen-2-bold" />
                        </span>
                        <input
                          className="log-note-input"
                          value={label}
                          onChange={(e) => setLabel(e.target.value)}
                          maxLength={LABEL_MAX}
                          placeholder="What was it for? (optional)"
                          autoComplete="off"
                          enterKeyHint="done"
                          aria-label="Note"
                        />
                      </label>
                    </li>
                  </ul>

                  {splitting && (
                    <section className="log-split">
                      <h3 className="section-caption">Parts</h3>
                      <div className="card log-split-card">
                        <SplitPartRows
                          total={splitTotal}
                          parts={splitState.parts}
                          dispatch={dispatchSplit}
                          items={items}
                          texts={splitTexts}
                          setTexts={setSplitTexts}
                          onPickItem={(i) => openPicker(i)}
                          money={(n) => fmt(n)}
                        />
                      </div>
                      <p className="section-footer">The last part gets whatever is left.</p>
                    </section>
                  )}

                  {error && (
                    <p className="sheet-error" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="sheet-actions log-actions">
                    <button
                      type="submit"
                      className="btn btn--primary"
                      disabled={spend.isPending || split.isPending}
                      aria-busy={spend.isPending || split.isPending || undefined}
                    >
                      {spend.isPending || split.isPending ? "Logging…" : splitting ? "Log split" : "Log spend"}
                    </button>
                  </div>
                </form>
              </>
            )}

            {view === "pick" && (
              <>
                <header className="sheet-header picker-head">
                  {backBtn("form")}
                  <Drawer.Title className="sheet-title">Pick an item</Drawer.Title>
                  {closeBtn}
                </header>
                <AllocateItemList
                  items={pickerItems}
                  chosenId={pickerChosen}
                  onChoose={onPicked}
                  onCreateNew={() => {
                    if (initialCategoryId) startCreate(initialCategoryId);
                    else setView("category");
                  }}
                  currency={currency}
                  searchable
                  fill
                  emptyText={categoryName ? `No ${categoryName} items yet. Create one above.` : undefined}
                />
              </>
            )}

            {view === "category" && (
              <>
                <header className="sheet-header picker-head">
                  {backBtn("pick")}
                  <Drawer.Title className="sheet-title">Add to which category?</Drawer.Title>
                  {closeBtn}
                </header>
                <div className="mt-3">
                  <CategoryPickList
                    categories={categories}
                    onPick={startCreate}
                    emptyText="No categories yet. Create a budget first, then come back to log this spend."
                  />
                </div>
              </>
            )}

            {view === "done" && (
              <>
                <header className="sheet-header">
                  <Drawer.Title className="sheet-title">Spend logged</Drawer.Title>
                  {closeBtn}
                </header>
                <div className="log-done">
                  <Icon name="solar:check-circle-bold" className="log-done-icon" />
                  <p
                    className="figure figure--md"
                    style={{ fontSize: fitFontSize(fmt(parsedAmount), 28, 20, 12) }}
                  >
                    {fmt(parsedAmount)}
                  </p>
                  {result && <AllocationStatus result={result} fmt={(n) => fmt(n)} />}
                  {splitCount !== null && <p className="log-done-note">Split across {splitCount} items</p>}
                </div>
                <div className="sheet-actions">
                  <button type="button" className="btn btn--primary" onClick={() => onOpenChange(false)}>
                    Done
                  </button>
                  <button type="button" className="btn btn--gray" onClick={startOver}>
                    Log another
                  </button>
                </div>
              </>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Create-new item - full editor, scoped to the chosen category */}
      <ItemDetailSheet
        item={
          open && createCategoryId && createMeta
            ? {
                id: NEW_ITEM_ID,
                // A split part's item is not the whole spend - don't prefill its label.
                name: createPartIndex !== null ? "" : labelTrimmed,
                planned: 0,
                actual: 0,
                is_completed: false,
                notes: null,
              }
            : null
        }
        category={{
          name: createMeta?.name ?? "",
          icon: createMeta?.icon ?? null,
          type: createMeta?.type ?? null,
          allocation: createMeta?.allocation ?? 0,
          otherItemsPlanned: createMeta?.plannedTotal ?? 0,
        }}
        linkTargets={linkTargets}
        hideActual
        onClose={() => {
          // Created or abandoned, the editor session is over: back to the form.
          createdItemRef.current = null;
          setCreateCategoryId(null);
          setCreatePartIndex(null);
          setView((v) => (v === "done" ? v : "form"));
        }}
        onCreate={handleCreateItem}
        onSave={async () => {}}
        onDelete={() => {}}
      />
    </>
  );
}
