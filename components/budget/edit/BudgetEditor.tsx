"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { NavAction } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import type { categoryPaint } from "@/components/budget/CategoryRing";
import {
  CategoryTiles,
  DraftEditRow,
  EditHero,
  ItemEditRow,
  PinnedLine,
  TotalRow,
} from "@/components/budget/edit/parts";
import { SuggestionChips, TotalStep } from "@/components/budget/edit/NewMonth";
import { UndoBar } from "@/components/budget/edit/UndoBar";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { amountToInput, formatAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import { leftToAssign, resolveTotal, suggestionsFor, typedFromInput, type TypedTotal } from "@/lib/budget/editPlan";
import { createPendingDelete } from "@/lib/budget/pendingDelete";
import { nextEditView, type EditRow, type EditView } from "@/lib/budget/editRows";
import {
  useAddBudgetItem,
  useDeleteBudgetItem,
  useUpdateBudgetItem,
  useUpdateCategoryAllocation,
} from "@/lib/hooks/useBudget";
import { categoryDataKey } from "@/lib/hooks/useCategoryData";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { markPlanReviewed, useLastCycleHints } from "@/lib/hooks/useLastCycleHints";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { useCurrency } from "@/lib/providers/CurrencyProvider";

export interface EditorItem {
  id: string;
  name: string;
  planned: number;
  actual: number;
}

export interface EditorCategory {
  id: string;
  /** The stored row's id, once a temporary id has been replaced. */
  durableId: string;
  name: string;
  icon?: string | null;
  allocated: number;
  items: EditorItem[];
  loaded: boolean;
  paint: ReturnType<typeof categoryPaint>;
}

type Row = EditRow<EditorCategory, EditorItem>;

interface Draft {
  key: string;
  category: string;
  name: string;
  amount: string;
  suggested: boolean;
  /** Set once saved: the draft gives way when this item shows up in the list. */
  savedId?: string;
  saving?: boolean;
}

interface Deleted {
  key: string;
  rowKey: string;
  name: string;
}

/**
 * Budget Edit mode: what is left to assign, the categories as tiles, then the
 * items of one category. Category totals follow lib/budget/editPlan.ts. Every
 * edit is saved when its field loses focus, item first, then category total.
 */
export function BudgetEditor({
  month,
  year,
  monthLabel,
  monthName,
  budgetId,
  previous,
  totalBudget,
  categories,
  initialCategoryId,
  onSaveTotal,
  totalError,
  onDone,
}: {
  month: number;
  year: number;
  monthLabel: string;
  /** "January": what the first step calls this cycle. */
  monthName: string;
  budgetId: string;
  /** The nearest earlier plan, if there is one. */
  previous: { id: string; label: string; totalBudget: number } | null;
  totalBudget: number;
  categories: EditorCategory[];
  initialCategoryId: string | null;
  onSaveTotal: (total: number) => void;
  totalError: string | null;
  onDone: () => void;
}) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const { locale } = useCurrency().def;
  const qc = useQueryClient();
  const addItem = useAddBudgetItem();
  const updateItem = useUpdateBudgetItem();
  const deleteItem = useDeleteBudgetItem();
  const updateAllocation = useUpdateCategoryAllocation();

  const copied = useLastCycleHints(budgetId, month, year, previous);

  // ─── What is on screen ─────────────────────────────────────────────────────

  const [view, setView] = useState<EditView<EditorCategory, EditorItem>>(() => nextEditView(null, categories));
  const [seen, setSeen] = useState(categories);
  if (seen !== categories) {
    setSeen(categories);
    setView(nextEditView(view, categories));
  }

  const [picked, setPicked] = useState<string | null>(
    () => view.rows.find((r) => r.category.id === initialCategoryId)?.key ?? null,
  );
  const current = view.rows.find((r) => r.key === picked) ?? view.rows[0] ?? null;

  // Typed this session, by row key. Item text stays after saving, so the
  // figures never wait for the refetch.
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, TypedTotal>>({});
  const [totalEdit, setTotalEdit] = useState<{ key: string; text: string; from: string } | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [undo, setUndo] = useState<Deleted | null>(null);
  const [confirming, setConfirming] = useState<{ row: Row; key: string; item: EditorItem } | null>(null);
  // Apart from `confirming`, so the text stays while the sheet slides away.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [budgetText, setBudgetText] = useState(() => amountToInput(totalBudget, locale));
  const [editingBudget, setEditingBudget] = useState(false);

  // A budget with nothing in it yet starts with its total.
  const [firstStep, setFirstStep] = useState(
    () => totalBudget === 0 && categories.every((c) => c.items.length === 0 && c.allocated === 0),
  );

  const itemsOf = (row: Row) => row.items.filter(({ key }) => !removed.has(key));
  const draftsOf = (row: Row) =>
    drafts.filter((d) => d.category === row.key && !row.items.some(({ item }) => item.id === d.savedId));
  const plannedOf = (key: string, item: EditorItem) =>
    amounts[key] === undefined ? item.planned : parseAmountInput(amounts[key], locale);
  const sumOf = (row: Row, except?: string) =>
    itemsOf(row).reduce((sum, { key, item }) => (key === except ? sum : sum + plannedOf(key, item)), 0) +
    draftsOf(row).reduce(
      (sum, d) => (d.key === except || !d.name.trim() ? sum : sum + parseAmountInput(d.amount, locale)),
      0,
    );
  const typedOf = (row: Row): TypedTotal => (typed[row.key] === undefined ? row.initial : typed[row.key]);
  // Until its items have loaded, a category only has its saved total.
  const totalOf = (row: Row) =>
    row.ready
      ? resolveTotal(typedOf(row), sumOf(row))
      : { total: row.category.allocated, raisedBy: 0, unplanned: 0 };

  const budget = parseAmountInput(budgetText, locale);
  const left = leftToAssign(
    budget,
    view.rows.map((row) => totalOf(row).total),
  );

  // ─── Saving ────────────────────────────────────────────────────────────────

  const pending = useRef<Promise<unknown>[]>([]);
  const savedTotals = useRef(new Map<string, number>());
  const track = (promise: Promise<unknown>) => {
    pending.current.push(promise.catch(() => haptic.error()));
  };

  function saveCategoryTotal(row: Row, sum: number, own: TypedTotal = typedOf(row)) {
    const { total } = resolveTotal(own, sum);
    if (total === (savedTotals.current.get(row.key) ?? row.category.allocated)) return;
    savedTotals.current.set(row.key, total);
    track(
      updateAllocation.mutateAsync({ categoryId: row.category.durableId, allocatedAmount: total, month, year }),
    );
  }

  function commitAmount(row: Row, key: string, item: EditorItem) {
    if (amounts[key] === undefined) return;
    const planned = plannedOf(key, item);
    if (planned !== item.planned) {
      track(updateItem.mutateAsync({ itemId: item.id, updates: { planned_amount: planned }, month, year }));
    }
    saveCategoryTotal(row, sumOf(row));
  }

  function commitTotal(row: Row) {
    if (!totalEdit) return;
    setTotalEdit(null);
    // Looking at the total without changing it must not turn it into a typed one.
    if (totalEdit.text === totalEdit.from) return;
    const own = typedFromInput(parseAmountInput(totalEdit.text, locale));
    setTyped((prev) => ({ ...prev, [row.key]: own }));
    saveCategoryTotal(row, sumOf(row), own);
  }

  // ─── Deleting: hidden at once, saved when Undo runs out ────────────────────

  function commitDelete({ key, rowKey }: Deleted) {
    setUndo((prev) => (prev?.key === key ? null : prev));
    // Looked up now: the item may have got its real id since the tap.
    const row = view.rows.find((r) => r.key === rowKey);
    const item = row?.items.find((r) => r.key === key)?.item;
    if (!row || !item) return;
    track(deleteItem.mutateAsync({ itemId: item.id, month, year }));
    saveCategoryTotal(row, sumOf(row, key));
  }
  const commitDeleteRef = useRef(commitDelete);
  useEffect(() => {
    commitDeleteRef.current = commitDelete;
  });
  const pendingDelete = useRef<ReturnType<typeof createPendingDelete<Deleted>> | null>(null);

  // Leaving the screen (another tab, the app in the background) ends the wait.
  useEffect(() => {
    const deletes = (pendingDelete.current ??= createPendingDelete<Deleted>((d) => commitDeleteRef.current(d)));
    const onHide = () => {
      if (document.visibilityState === "hidden") deletes.flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      deletes.flush();
    };
  }, []);

  function removeItem(row: Row, key: string, item: EditorItem) {
    haptic.heavy();
    const deleted = { key, rowKey: row.key, name: item.name };
    setRemoved((prev) => new Set(prev).add(key));
    pendingDelete.current?.start(deleted);
    setUndo(deleted);
  }

  function askRemove(row: Row, key: string, item: EditorItem) {
    setOpenRow(null);
    if (item.actual > 0) {
      setConfirming({ row, key, item });
      setConfirmOpen(true);
    } else removeItem(row, key, item);
  }

  function undoRemove() {
    const back = pendingDelete.current?.undo();
    setUndo(null);
    if (!back) return;
    haptic.light();
    setRemoved((prev) => {
      const next = new Set(prev);
      next.delete(back.key);
      return next;
    });
    // Another edit may have saved the total without this item meanwhile.
    const row = view.rows.find((r) => r.key === back.rowKey);
    const found = row?.items.find((r) => r.key === back.key);
    if (row && found) saveCategoryTotal(row, sumOf(row) + plannedOf(found.key, found.item));
  }

  const draftSeq = useRef(0);
  const committed = useRef(new Set<string>());
  const patchDraft = (key: string, patch: Partial<Draft>) =>
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  function addDraft(row: Row, name = "") {
    haptic.light();
    setOpenRow(null);
    draftSeq.current += 1;
    const key = `draft-${draftSeq.current}`;
    setDrafts((prev) => [...prev, { key, category: row.key, name, amount: "", suggested: name !== "" }]);
  }

  function commitDraft(row: Row, draft: Draft) {
    const name = draft.name.trim();
    if (committed.current.has(draft.key)) return;
    if (!name) {
      // Left untouched: no blank row stays behind.
      if (!draft.amount) setDrafts((prev) => prev.filter((d) => d.key !== draft.key));
      return;
    }
    committed.current.add(draft.key);
    patchDraft(draft.key, { saving: true });
    haptic.success();
    track(
      (async () => {
        try {
          const { id } = await addItem.mutateAsync({
            categoryId: row.category.durableId,
            name,
            planned: parseAmountInput(draft.amount, locale),
            month,
            year,
          });
          patchDraft(draft.key, { savedId: id });
          await qc.refetchQueries({ queryKey: categoryDataKey(row.category.id) });
          setDrafts((prev) => prev.filter((d) => d.key !== draft.key));
        } catch (err) {
          committed.current.delete(draft.key);
          patchDraft(draft.key, { saving: false });
          throw err;
        }
      })(),
    );
    saveCategoryTotal(row, sumOf(row));
  }

  function commitBudget() {
    setEditingBudget(false);
    if (budget !== totalBudget) onSaveTotal(budget);
  }

  async function done() {
    // Before the blur, which may save a newer category total.
    pendingDelete.current?.flush();
    // A focused field saves through its own onBlur.
    (document.activeElement as HTMLElement | null)?.blur?.();
    haptic.light();
    await Promise.allSettled(pending.current);
    markPlanReviewed(year, month);
    onDone();
  }

  // ─── Screen ────────────────────────────────────────────────────────────────

  useEffect(() => {
    document.documentElement.classList.add("is-budget-editing");
    return () => document.documentElement.classList.remove("is-budget-editing");
  }, []);

  const figureRef = useRef<HTMLParagraphElement>(null);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const figure = figureRef.current;
    if (!figure) return;
    const observer = new IntersectionObserver(([entry]) =>
      setPinned(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(figure);
    return () => observer.disconnect();
  }, [firstStep]);

  const total = current ? totalOf(current) : null;
  const focusedTotal = current && totalEdit?.key === current.key ? totalEdit : null;

  const tiles = view.rows.map((row) => ({
    key: row.key,
    name: row.category.name,
    glyph: categoryIcon(row.category.icon, row.category.name),
    paint: row.category.paint,
    total: totalOf(row).total,
  }));
  const suggestions = current?.startedEmpty
    ? suggestionsFor(current.category.name, [
        ...itemsOf(current).map(({ item }) => item.name),
        ...draftsOf(current).map((d) => d.name),
      ])
    : [];

  if (firstStep) {
    return (
      <TotalStep
        monthName={monthName}
        previous={previous}
        tiles={tiles}
        onCancel={onDone}
        onSet={(value) => {
          haptic.success();
          setBudgetText(amountToInput(value, locale));
          setFirstStep(false);
          onSaveTotal(value);
        }}
      />
    );
  }

  return (
    <div className="budget-editor">
      <div className="edit-pin-slot">{pinned && <PinnedLine left={left} onDone={() => void done()} />}</div>
      <header className="budget-topbar">
        <span className="budget-month-button" id="budget-period-picker">
          {monthLabel}
        </span>
        <NavAction id="add-category-inline" bold onClick={() => void done()}>
          Done
        </NavAction>
      </header>

      <EditHero
        left={left}
        total={budget}
        totalText={budgetText}
        editingTotal={editingBudget}
        error={totalError}
        figureRef={figureRef}
        onEditTotal={() => setEditingBudget(true)}
        onTotalText={(text) => setBudgetText(formatAmountInput(text, locale))}
        onTotalBlur={commitBudget}
      >
        {copied && <p className="edit-hero-label">Copied from {copied.label}</p>}
      </EditHero>

      <CategoryTiles
        tiles={tiles}
        selected={current?.key ?? null}
        onSelect={(key) => {
          haptic.selection();
          (document.activeElement as HTMLElement | null)?.blur?.();
          setOpenRow(null);
          setPicked(key);
        }}
      />

      {current && total && (
        <section key={current.key} className="edit-card" aria-label={current.category.name}>
          <ul className="list edit-list">
            <TotalRow
              name={current.category.name}
              text={focusedTotal ? focusedTotal.text : amountToInput(total.total, locale)}
              raisedBy={focusedTotal ? 0 : total.raisedBy}
              disabled={!current.ready}
              onFocus={() => {
                const text = amountToInput(total.total, locale);
                setTotalEdit({ key: current.key, text, from: text });
              }}
              onText={(text) =>
                setTotalEdit((prev) => (prev ? { ...prev, text: formatAmountInput(text, locale) } : prev))
              }
              onBlur={() => commitTotal(current)}
            />
            {itemsOf(current).map(({ key, item }) => (
              <ItemEditRow
                key={key}
                id={key}
                name={item.name}
                hint={
                  copied && copied.hints[item.id] !== undefined
                    ? `Spent ${fmt(copied.hints[item.id])} in ${copied.label}`
                    : undefined
                }
                amount={amounts[key] ?? amountToInput(item.planned, locale)}
                open={openRow === key}
                onOpenChange={(open) => setOpenRow(open ? key : null)}
                onMinus={() => {
                  haptic.selection();
                  setOpenRow(openRow === key ? null : key);
                }}
                onDelete={() => askRemove(current, key, item)}
                onAmount={(text) => setAmounts((prev) => ({ ...prev, [key]: formatAmountInput(text, locale) }))}
                onAmountBlur={() => commitAmount(current, key, item)}
              />
            ))}
            {draftsOf(current).map((draft) => (
              <DraftEditRow
                key={draft.key}
                id={draft.key}
                name={draft.name}
                amount={draft.amount}
                saving={!!draft.saving}
                suggested={draft.suggested}
                open={openRow === draft.key}
                onOpenChange={(open) => setOpenRow(open ? draft.key : null)}
                onDelete={() => {
                  if (draft.saving) return;
                  setOpenRow(null);
                  setDrafts((prev) => prev.filter((d) => d.key !== draft.key));
                  // Another edit may have saved the total with this row in it.
                  saveCategoryTotal(current, sumOf(current, draft.key));
                }}
                onName={(name) => patchDraft(draft.key, { name })}
                onAmount={(text) => patchDraft(draft.key, { amount: formatAmountInput(text, locale) })}
                onLeave={() => commitDraft(current, draft)}
              />
            ))}
            {suggestions.length > 0 && (
              <li>
                <SuggestionChips names={suggestions} onPick={(name) => addDraft(current, name)} />
              </li>
            )}
            {current.ready && (
              <li>
                <button
                  type="button"
                  className="edit-row edit-add"
                  // Keeps focus until the new row takes it, so the list does not shift under the tap.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => addDraft(current)}
                >
                  <Icon name="solar:add-circle-bold" />
                  {suggestions.length > 0 ? "Add your own" : "Add item"}
                </button>
              </li>
            )}
          </ul>
          {total.unplanned > 0 && !focusedTotal && (
            <p className="section-footer">{fmt(total.unplanned)} not given to items yet.</p>
          )}
        </section>
      )}

      {undo && <UndoBar name={undo.name} onUndo={undoRemove} />}
      <ConfirmDrawer
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          if (confirming) removeItem(confirming.row, confirming.key, confirming.item);
          setConfirmOpen(false);
        }}
        title={`Delete ${confirming?.item.name ?? "item"}?`}
        description={`${fmt(confirming?.item.actual ?? 0)} is already logged here. It stays in Transactions but stops counting in this budget.`}
        confirmText="Delete"
      />
    </div>
  );
}
