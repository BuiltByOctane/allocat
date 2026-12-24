"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useState,
  type CSSProperties,
} from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Caption, NavAction, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useSync } from "@/lib/hooks/useSync";
import {
  useAddBudgetItem,
  useUpdateBudgetTotal,
  useEnsureBudgetRow,
  useSetupBudget,
  budgetKey,
  LOCAL_FIRST,
} from "@/lib/hooks/useBudget";
import { categoryDataKey, getCategoryFromIDB } from "@/lib/hooks/useCategoryData";
import { getCategoryData } from "@/lib/actions/budget";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { useCarrySource } from "@/lib/hooks/useBudgetCarry";
import { comparePeriods, stepPeriod } from "@/lib/budget/carry";
import { formatPeriodLabel, type ResolvedPeriod } from "@/lib/budget/period";
import { useCurrentPeriod, usePeriodNavigator } from "@/lib/hooks/useCurrentPeriod";
import { categoryTotals, notAssignedToCategories } from "@/lib/budget/assign";
import { FIXED_CATEGORIES, fixedOrder } from "@/lib/budget/fixedCategories";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { fitFontSize } from "@/lib/utils/fitText";
import { CategoryRing, categoryPaint } from "@/components/budget/CategoryRing";
import { BudgetEditor } from "@/components/budget/edit/BudgetEditor";
import { BudgetHero } from "@/components/budget/BudgetHero";
import { BudgetMonthSheet } from "@/components/budget/BudgetMonthSheet";
import { budgetCategoryHref, budgetCycleHref, showBudgetUrl } from "@/components/budget/budgetUrl";
import { useCopyPlan } from "@/components/budget/useCopyPlan";
import type { StartDayGate } from "@/components/budget/useStartDayGate";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Synchronous calendar-month window (12 back through 3 forward from today),
 * shown until the cycle-aware window below resolves from IDB.
 */
function calendarMonthOptions(viewMonth: number, viewYear: number) {
  const now = new Date();
  const options: PeriodOption[] = [];
  const seen = new Set<string>();
  const push = (p: { month: number; year: number }) => {
    const value = `${p.year}-${p.month}`;
    if (seen.has(value)) return;
    seen.add(value);
    options.push({ value, label: `${MONTHS[p.month - 1]} ${p.year}` });
  };
  let cursor = stepPeriod(
    { month: now.getMonth() + 1, year: now.getFullYear() },
    -1
  );
  // Walk back to the window start (12 months back), then forward through +3.
  for (let i = 0; i < 11; i++) cursor = stepPeriod(cursor, -1);
  for (let i = 0; i < 16; i++) {
    push(cursor);
    cursor = stepPeriod(cursor, 1);
  }
  push({ month: viewMonth, year: viewYear });
  return sortOptions(options);
}

interface PeriodOption {
  value: string;
  label: string;
}

function sortOptions(options: PeriodOption[]): PeriodOption[] {
  return options.sort((a, b) => {
    const [ay, am] = a.value.split("-").map(Number);
    const [by, bm] = b.value.split("-").map(Number);
    return ay * 12 + am - (by * 12 + bm);
  });
}

/**
 * Rolling window for the cycle picker: 12 budget cycles back through 3 forward
 * from the CURRENT cycle, always including the viewed one. Steps by date, so
 * labels absorbed into a longer stored budget never appear. Values stay
 * "<year>-<month>" (the URL format); labels come from formatPeriodLabel, which
 * is "October 2026" for start-day-1 calendar months.
 */
async function cycleOptions(
  current: ResolvedPeriod,
  viewed: ResolvedPeriod,
  startDay: number,
  step: (from: ResolvedPeriod, delta: 1 | -1) => Promise<ResolvedPeriod>,
): Promise<PeriodOption[]> {
  const options: PeriodOption[] = [];
  const seen = new Set<string>();
  const push = (p: ResolvedPeriod) => {
    const value = `${p.year}-${p.month}`;
    if (seen.has(value)) return;
    seen.add(value);
    options.push({ value, label: formatPeriodLabel(p, startDay) });
  };
  let cursor = current;
  for (let i = 0; i < 12; i++) cursor = await step(cursor, -1);
  for (let i = 0; i < 16; i++) {
    push(cursor);
    if (i < 15) cursor = await step(cursor, 1);
  }
  push(viewed);
  return sortOptions(options);
}

interface CategoryData {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  type: string;
  allocated: number;
  spent: number;
  subtitle: string;
}

interface BudgetData {
  id: string;
  month: number;
  year: number;
  totalBudget: number;
  categories: CategoryData[];
}

interface BudgetItemRow {
  id: string;
  name: string;
  emoji?: string | null;
  planned: number;
  actual: number;
  link_type?: "asset" | "debt" | null;
  link_id?: string | null;
}

/** This device has opened Edit mode for a cycle (see seedStarter). */
const planEditedKey = (year: number, month: number) => `allocat-plan-edited:${year}-${month}`;

function markPlanEdited(year: number, month: number) {
  try {
    localStorage.setItem(planEditedKey(year, month), "1");
  } catch {
    /* storage blocked: the starter item may still be added */
  }
}

function wasPlanEdited(year: number, month: number): boolean {
  try {
    return localStorage.getItem(planEditedKey(year, month)) !== null;
  } catch {
    return false;
  }
}

/** A budget-creating action held while a new account picks its start day. */
export type BudgetCreateIntent =
  | { kind: "scratch" }
  | { kind: "carry" }
  | { kind: "total"; amount: number };

interface BudgetPageProps {
  data: BudgetData;
  defaultMonth: number;
  defaultYear: number;
  /** Asks a never-chosen account for its start day before the first row is created. */
  startDayGate: StartDayGate<BudgetCreateIntent>;
}

export default function BudgetPage({ data, defaultMonth, defaultYear, startDayGate }: BudgetPageProps) {
  const searchParams = useSearchParams();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const qc = useQueryClient();
  const { isHydrated } = useSync();
  const updateBudgetTotalMutation = useUpdateBudgetTotal();
  const addItemMutation = useAddBudgetItem();
  const setupMutation = useSetupBudget();
  const copyPlan = useCopyPlan();
  // When no budget row exists yet, data.id is "" (a virtual empty budget). The
  // real row is created on the first write; resolvedId holds it for this session
  // until the refetched data.id catches up. Always prefer data.id when present.
  const [resolvedId, setResolvedId] = useState("");
  // Why the budget row could not be created (e.g. the period overlaps another
  // budget). Shown next to whichever action triggered it.
  const [ensureError, setEnsureError] = useState<{ at: "total" | "create"; message: string } | null>(null);
  const effectiveBudgetId = data.id || resolvedId;
  // No budget row yet ⇒ the next action creates one: a never-chosen account
  // picks its start day first (startDayGate), then the action resumes.
  const needsRow = !effectiveBudgetId;
  const hasCategories = data.categories.length > 0;

  const ensureRow = useEnsureBudgetRow();
  const ensureBudgetId = useCallback(async (): Promise<string> => {
    if (data.id) return data.id;
    if (resolvedId) return resolvedId;
    // Online: real row from the server. Offline: temp_ row + queued INSERT.
    const id = await ensureRow(defaultMonth, defaultYear);
    setResolvedId(id);
    qc.invalidateQueries({ queryKey: budgetKey(defaultMonth, defaultYear) });
    qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
    return id;
  }, [data.id, resolvedId, ensureRow, defaultMonth, defaultYear, qc]);

  // ─── Cycle timing + month sheet ────────────────────────────────────────────

  const { period: currentPeriod, startDay, isLoading: periodLoading } = useCurrentPeriod();
  const nav = usePeriodNavigator();
  const viewedOrder = periodLoading
    ? 0
    : comparePeriods({ month: defaultMonth, year: defaultYear }, currentPeriod);
  const timing: "past" | "current" | "future" = viewedOrder < 0 ? "past" : viewedOrder > 0 ? "future" : "current";

  const [cycleOpts, setCycleOpts] = useState<{ key: string; options: PeriodOption[] } | null>(null);
  const optionsKey = `${currentPeriod.year}-${currentPeriod.month}:${currentPeriod.start}:${startDay}:${defaultYear}-${defaultMonth}`;
  useEffect(() => {
    if (periodLoading) return;
    let cancelled = false;
    void (async () => {
      const viewed = await nav.rangeFor({ month: defaultMonth, year: defaultYear });
      const options = await cycleOptions(currentPeriod, viewed, startDay, nav.step);
      if (!cancelled) setCycleOpts({ key: optionsKey, options });
    })();
    return () => {
      cancelled = true;
    };
  }, [periodLoading, currentPeriod, startDay, defaultMonth, defaultYear, nav, optionsKey]);
  const periodOptions =
    cycleOpts?.key === optionsKey
      ? cycleOpts.options
      : calendarMonthOptions(defaultMonth, defaultYear);
  const periodValue = `${defaultYear}-${defaultMonth}`;
  const currentValue = `${currentPeriod.year}-${currentPeriod.month}`;
  const periodLabel =
    periodOptions.find((o) => o.value === periodValue)?.label ?? `${MONTHS[defaultMonth - 1]} ${defaultYear}`;
  const [monthSheetOpen, setMonthSheetOpen] = useState(false);

  // The month a cycle is labelled by ("January"), for headings; the range label
  // (periodLabel) stays for the details, since cycles may not be calendar months.
  const cycleMonth = MONTHS[defaultMonth - 1];

  // Through browser history, not the router: see budgetUrl.ts (the URL may
  // still be another tab's, and a router push waits on the server).
  function pushPeriod(month: number, year: number) {
    showBudgetUrl(budgetCycleHref(month, year));
  }

  // ─── Creating a plan for an empty cycle ────────────────────────────────────

  const carrySource = useCarrySource(defaultMonth, defaultYear);
  const [creating, setCreating] = useState<"copy" | "scratch" | null>(null);
  // Set by "Start from scratch": enter Edit mode once the new categories render.
  const [editAfterCreate, setEditAfterCreate] = useState(false);

  const fail = (err: unknown, fallback: string) => {
    haptic.error();
    setEnsureError({ at: "create", message: err instanceof Error ? err.message : fallback });
  };

  async function runCopyFrom() {
    setCreating("copy");
    setEnsureError(null);
    try {
      const copied = await copyPlan({ month: defaultMonth, year: defaultYear }, carrySource.data?.id);
      if (copied) haptic.success();
      else fail(null, "There's no earlier plan to copy.");
    } catch (err) {
      fail(err, "Couldn't copy the plan.");
    } finally {
      setCreating(null);
    }
  }

  // "Start from scratch": the budget row + the four fixed categories, then Edit
  // mode so the total and items get set there.
  async function runStartFresh() {
    if (hasCategories) {
      startEditing();
      return;
    }
    setCreating("scratch");
    setEnsureError(null);
    try {
      const budgetId = await ensureBudgetId();
      await setupMutation.mutateAsync({
        budgetId,
        month: defaultMonth,
        year: defaultYear,
        totalBudget: 0,
        templateId: null,
        categories: FIXED_CATEGORIES.map((c) => ({
          id: crypto.randomUUID(),
          name: c.name,
          icon: c.emoji,
          allocation: 0,
          allocationPct: null,
          items: [],
        })),
      });
      setEditAfterCreate(true);
    } catch (err) {
      fail(err, "Couldn't create the budget.");
    } finally {
      setCreating(null);
    }
  }


  function gated(intent: BudgetCreateIntent, run: () => Promise<void>) {
    haptic.light();
    void (async () => {
      if (needsRow && !(await startDayGate.request(intent))) return;
      await run();
    })();
  }

  // "Copy to this month" from a past cycle: its plan into the current cycle.
  const [copyingToCurrent, setCopyingToCurrent] = useState(false);
  async function copyToCurrent() {
    if (copyingToCurrent || !data.id) return;
    haptic.light();
    setCopyingToCurrent(true);
    try {
      const copied = await copyPlan({ month: currentPeriod.month, year: currentPeriod.year }, data.id);
      if (copied) {
        haptic.success();
        pushPeriod(currentPeriod.month, currentPeriod.year);
      } else haptic.error();
    } catch {
      haptic.error();
    } finally {
      setCopyingToCurrent(false);
    }
  }

  // ─── Budget total ──────────────────────────────────────────────────────────

  function handleUpdateBudget(totalAmount: number) {
    void (async () => {
      if (needsRow && !(await startDayGate.request({ kind: "total", amount: totalAmount }))) return;
      runUpdateBudget(totalAmount);
    })();
  }

  function runUpdateBudget(totalAmount: number) {
    void (async () => {
      setEnsureError(null);
      let budgetId: string;
      try {
        budgetId = await ensureBudgetId();
      } catch (err) {
        haptic.error();
        setEnsureError({ at: "total", message: err instanceof Error ? err.message : "Couldn't create the budget." });
        return;
      }
      updateBudgetTotalMutation.mutate({
        budgetId,
        totalAmount,
        month: defaultMonth,
        year: defaultYear,
      });
    })();
  }

  // Replay the action the start-day pick interrupted. Runs after the render
  // that carries the re-resolved period, so it targets the cycle under the
  // chosen day (this page may have re-mounted in between).
  const replayCreate = useEffectEvent((intent: BudgetCreateIntent) => {
    if (intent.kind === "scratch") void runStartFresh();
    else if (intent.kind === "carry") void runCopyFrom();
    else runUpdateBudget(intent.amount);
  });
  const { resume, clearResume } = startDayGate;
  useEffect(() => {
    if (!resume) return;
    clearResume();
    replayCreate(resume.intent);
  }, [resume, clearResume]);

  const budgetTotalError = updateBudgetTotalMutation.isError
    ? updateBudgetTotalMutation.error instanceof Error
      ? updateBudgetTotalMutation.error.message
      : "Couldn't update the total budget right now."
    : null;
  const totalError = ensureError?.at === "total" ? ensureError.message : budgetTotalError;

  // ─── Items of every category (category detail queries, IDB-first) ──────────

  const categoryQueries = useQueries({
    queries: data.categories.map((cat) => ({
      queryKey: categoryDataKey(cat.id),
      networkMode: LOCAL_FIRST,
      queryFn: async () => (await getCategoryFromIDB(cat.id)) ?? getCategoryData(cat.id),
    })),
  });

  const categories = data.categories
    .map((cat, index) => {
      const detail = categoryQueries[index]?.data ?? null;
      const items: BudgetItemRow[] = detail?.items ?? [];
      return {
        ...cat,
        color: detail?.color ?? cat.color ?? null,
        items,
        totals: categoryTotals(items, cat.allocated),
        loaded: !!categoryQueries[index]?.isSuccess,
        durableId: detail?.id ?? cat.id,
        index,
      };
    })
    // Fixed categories in their order (Needs, Wants, Savings, Other); legacy
    // categories keep their stored order after them.
    .sort((a, b) => fixedOrder(a.name) - fixedOrder(b.name) || a.index - b.index)
    .map((cat, position) => ({ ...cat, paint: categoryPaint(cat.name, cat.color, position) }));
  const allItems = categories.flatMap((c) => c.items);
  const categoriesLoaded = categories.every((c) => c.loaded);

  // A category set up with only an allocation gets one starter item ("Item 1")
  // holding it, the first time it is shown - items carry the plan here. Once
  // per category (flag), never for tour data, and only once IDB is hydrated so
  // a half-pulled item list can't trigger it. Never in a cycle planned in Edit
  // mode: a total typed there without items is what the user wants.
  const seedKey = categories
    .filter((c) => c.loaded && c.items.length === 0 && c.allocated > 0)
    .map((c) => `${c.durableId}:${c.allocated}`)
    .join("|");
  const seedStarter = useEffectEvent(() => {
    if (wasPlanEdited(defaultYear, defaultMonth)) return;
    for (const cat of categories) {
      if (!cat.loaded || cat.items.length > 0 || cat.allocated <= 0) continue;
      const flag = `allocat-cat-seeded:${cat.durableId}`;
      try {
        if (localStorage.getItem(flag)) continue;
        localStorage.setItem(flag, "1");
      } catch {
        continue;
      }
      addItemMutation.mutate({
        categoryId: cat.durableId,
        name: "Item 1",
        planned: cat.allocated,
        month: defaultMonth,
        year: defaultYear,
      });
    }
  });
  useEffect(() => {
    if (!isHydrated || !seedKey) return;
    seedStarter();
  }, [isHydrated, seedKey]);

  // Nothing planned in this cycle: no categories, or categories with no items,
  // no total and no allocation (e.g. "Start from scratch" left untouched).
  const isEmptyCycle =
    !hasCategories ||
    (categoriesLoaded &&
      allItems.length === 0 &&
      data.totalBudget === 0 &&
      categories.every((c) => c.allocated <= 0));

  // ─── Selected category (?category=<id>) ────────────────────────────────────

  const categoryParam = searchParams.get("category");
  // The tapped card is selected at once; the URL (?category=) follows a beat
  // later via history.replaceState. Waiting for it delayed the selection animation.
  // Any URL change (the catch-up, or back/forward) hands control back to it.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [seenParam, setSeenParam] = useState(categoryParam);
  if (seenParam !== categoryParam) {
    setSeenParam(categoryParam);
    setPickedId(null);
  }
  const selectedKey = pickedId ?? categoryParam;
  const selectedIndex = Math.max(
    0,
    categories.findIndex((c) => c.id === selectedKey || c.durableId === selectedKey),
  );
  const selected = categories[selectedIndex] ?? null;

  function selectCategory(id: string) {
    haptic.selection();
    setPickedId(id);
    showBudgetUrl(budgetCategoryHref(searchParams.toString(), id), "replace");
  }

  // ─── Edit mode ─────────────────────────────────────────────────────────────

  // Held per cycle: going back to another month must close Edit mode, which
  // also saves a delete still waiting for its Undo.
  const cycle = `${defaultYear}-${defaultMonth}`;
  const [editingCycle, setEditingCycle] = useState<string | null>(null);
  if (editingCycle !== null && editingCycle !== cycle) setEditingCycle(null);
  const editing = editingCycle === cycle;
  function startEditing() {
    haptic.light();
    markPlanEdited(defaultYear, defaultMonth);
    setEditingCycle(cycle);
  }

  // After "Start from scratch", open Edit mode once the new categories arrive.
  const openEditor = useEffectEvent(() => {
    setEditAfterCreate(false);
    startEditing();
  });
  useEffect(() => {
    if (editAfterCreate && hasCategories) openEditor();
  }, [editAfterCreate, hasCategories]);

  // ─── View numbers ──────────────────────────────────────────────────────────

  const unassigned = notAssignedToCategories(
    data.totalBudget,
    categories.map((c) => ({ planned: c.totals.planned })),
  );
  const assigned = data.totalBudget - unassigned;
  const overAssigned = unassigned < 0;
  const assignedShare = data.totalBudget > 0 ? assigned / data.totalBudget : assigned > 0 ? 1 : 0;
  const showPlan = hasCategories && !isEmptyCycle;
  const canEdit = hasCategories && timing !== "past";

  const createError = ensureError?.at === "create" ? ensureError.message : null;
  const source = carrySource.data ?? null;

  if (editing) {
    return (
      <Page tabbed className="budget is-editing">
        <h1 className="visually-hidden">Edit budget</h1>
        <BudgetEditor
          month={defaultMonth}
          year={defaultYear}
          monthLabel={periodLabel}
          monthName={cycleMonth}
          budgetId={effectiveBudgetId}
          previous={carrySource.data ?? null}
          totalBudget={data.totalBudget}
          categories={categories}
          initialCategoryId={selected?.id ?? null}
          onSaveTotal={handleUpdateBudget}
          totalError={totalError}
          onDone={() => setEditingCycle(null)}
        />
      </Page>
    );
  }

  return (
    <Page tabbed className="budget">
      <h1 className="visually-hidden">Budget</h1>
      <header className="budget-topbar">
        <button
          type="button"
          className="budget-month-button"
          id="budget-period-picker"
          aria-haspopup="dialog"
          aria-label={`Choose month, ${periodLabel}`}
          onClick={() => {
            haptic.selection();
            setMonthSheetOpen(true);
          }}
        >
          <span>{periodLabel}</span>
          <Icon name="solar:alt-arrow-down-linear" />
        </button>
        {canEdit && (
          <NavAction id="add-category-inline" onClick={startEditing}>
            Edit
          </NavAction>
        )}
      </header>

      {/* No plan in this cycle: no spent figure or chart, just the setup options. */}
      {!isEmptyCycle && (
        <BudgetHero
          month={defaultMonth}
          year={defaultYear}
          spent={allItems.reduce((sum, i) => sum + i.actual, 0)}
          budget={data.totalBudget}
        />
      )}

      {isEmptyCycle && (hasCategories ? categoriesLoaded : true) && (
        <section className="section budget-month-empty" id="budget-empty-state">
          <div className="empty">
            <span className="empty-icon">
              <Icon name="solar:calendar-add-bold" />
            </span>
            <p className="empty-title">
              {timing === "future" ? `Plan ${cycleMonth} ahead` : `No budget for ${cycleMonth}`}
            </p>
            <p className="empty-text">
              {timing === "past"
                ? `You didn't set a budget for ${periodLabel}.`
                : source
                  ? `Start from ${source.label}'s plan or set ${cycleMonth} up from scratch.`
                  : `Set the total, then add items to Needs, Wants, Savings and Other.`}
            </p>
            {timing !== "past" && (
              <ul className="list budget-month-options">
                {source && (
                  <li>
                    <button
                      type="button"
                      className="row"
                      disabled={creating !== null}
                      aria-busy={creating === "copy"}
                      onClick={() => gated({ kind: "carry" }, runCopyFrom)}
                    >
                      <span className="row-icon tone-blue">
                        <Icon name="solar:copy-bold" />
                      </span>
                      <span className="row-body">
                        <span className="row-title row-title--strong">Copy {source.label}&apos;s plan</span>
                        <span className="row-subtitle">
                          {fmt(source.totalBudget)} · {source.itemCount} {source.itemCount === 1 ? "item" : "items"}
                        </span>
                      </span>
                      <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                    </button>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    className="row"
                    disabled={creating !== null}
                    aria-busy={creating === "scratch"}
                    onClick={() => gated({ kind: "scratch" }, runStartFresh)}
                  >
                    <span className="row-icon tone-gray">
                      <Icon name="solar:pen-new-square-bold" />
                    </span>
                    <span className="row-body">
                      <span className="row-title row-title--strong">Start from scratch</span>
                      <span className="row-subtitle">Set the total and add items yourself</span>
                    </span>
                    <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                  </button>
                </li>
              </ul>
            )}
            {createError && (
              <p className="budget-month-error" role="alert">
                {createError}
              </p>
            )}
          </div>
        </section>
      )}

      {showPlan && (
        <section className="section budget-assign-section" id="budget-hero-section">
          <div className={`card budget-assign${overAssigned ? " is-over" : ""}`} aria-label="Budget plan">
            <svg className="budget-assign-ring" viewBox="0 0 52 52" aria-hidden>
              <circle className="budget-assign-track" cx="26" cy="26" r="22" pathLength={100} />
              <circle
                className="budget-assign-fill"
                cx="26"
                cy="26"
                r="22"
                pathLength={100}
                strokeDasharray={100}
                strokeDashoffset={100 - Math.min(100, assignedShare * 100)}
              />
            </svg>
            <p className="budget-assign-title">
              {overAssigned ? `${fmt(-unassigned)} over-assigned` : `${fmt(unassigned)} not assigned`}
            </p>
          </div>
          {totalError && (
            <p className="budget-plan-error" role="alert">
              {totalError}
            </p>
          )}
        </section>
      )}

      {showPlan && timing === "past" && (
        <section className="section budget-copy-section">
          <button
            type="button"
            className="btn btn--tinted"
            id="budget-copy"
            disabled={copyingToCurrent}
            aria-busy={copyingToCurrent}
            onClick={() => void copyToCurrent()}
          >
            <Icon name="solar:copy-linear" />
            Copy to this month
          </button>
        </section>
      )}

      {showPlan && (
        <>
          <section className="section" id="budget-categories-header">
            <div className="cat-cards" role="group" aria-label="Categories">
              {categories.map((cat, i) => {
                const { planned, spent, left, leftShare } = cat.totals;
                const over = planned > 0 && left < 0;
                const leftText = planned === 0 ? "No budget" : over ? `${fmt(-left)} over` : `${fmt(left)} left`;
                const totalText = planned === 0 ? "Nothing planned" : `/ ${fmt(planned)}`;
                return (
                  <button
                    key={cat.id}
                    id={i === 0 ? "budget-category-row-0" : undefined}
                    type="button"
                    className={`cat-card ${cat.paint.className}${over ? " is-over" : ""}`}
                    style={cat.paint.style}
                    aria-pressed={i === selectedIndex}
                    aria-label={`${cat.name}: ${leftText}${planned > 0 ? ` of ${fmt(planned)}` : ""}, ${fmt(spent)} spent`}
                    onClick={() => selectCategory(cat.id)}
                  >
                    <CategoryRing leftShare={leftShare} over={over}>
                      <span className="cat-card-tile row-icon">
                        <Icon name={categoryIcon(cat.icon, cat.name)} />
                      </span>
                    </CategoryRing>
                    <span className="cat-card-name">{cat.name}</span>
                    <span className="cat-card-left" style={{ fontSize: fitFontSize(leftText, 20, 12, 9) }}>
                      {leftText}
                    </span>
                    <span className="cat-card-total">{totalText}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {selected && (
            <section className="section">
              <Caption
                meta={
                  selected.totals.planned > 0
                    ? `${selected.totals.left < 0 ? `${fmt(-selected.totals.left)} over` : `${fmt(selected.totals.left)} left`} of ${fmt(selected.totals.planned)}`
                    : "Nothing planned"
                }
                danger={selected.totals.planned > 0 && selected.totals.left < 0}
              >
                {selected.name} · {selected.items.length} {selected.items.length === 1 ? "item" : "items"}
              </Caption>
              <ul className="list">
                {selected.items.length === 0 ? (
                  <li className="budget-empty-row">
                    {canEdit ? "No items yet. Tap Edit to add one." : "No items in this category."}
                  </li>
                ) : (
                  selected.items.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      paint={selected.paint}
                      glyph={categoryIcon(selected.icon, selected.name)}
                      onOpen={() => haptic.selection()}
                    />
                  ))
                )}
              </ul>
            </section>
          )}
        </>
      )}

      <BudgetMonthSheet
        open={monthSheetOpen}
        onOpenChange={setMonthSheetOpen}
        options={periodOptions}
        currentValue={currentValue}
        viewedValue={periodValue}
        onPick={(month, year) => {
          haptic.selection();
          setMonthSheetOpen(false);
          if (`${year}-${month}` !== periodValue) pushPeriod(month, year);
        }}
      />
    </Page>
  );
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

/** Item tile: the item's emoji if it has one, else the category glyph. Tinted by the parent's --row-color. */
function ItemTile({ emoji, glyph }: { emoji?: string | null; glyph: ReturnType<typeof categoryIcon> }) {
  return (
    <span className="row-icon row-icon--tint">
      {emoji ? <span className="budget-emoji">{emoji}</span> : <Icon name={glyph} />}
    </span>
  );
}

function ItemRow({
  item,
  paint,
  glyph,
  onOpen,
}: {
  item: BudgetItemRow;
  paint: { className: string; style?: CSSProperties };
  glyph: ReturnType<typeof categoryIcon>;
  onOpen: () => void;
}) {
  const fmt = useFormatCurrency();
  const left = item.planned - item.actual;
  const over = left < 0;
  const leftPct = item.planned > 0 ? Math.min(100, Math.max(0, (left / item.planned) * 100)) : 0;
  return (
    <li className={paint.className} style={paint.style}>
      <Link href={`/budget/item/${item.id}`} className={`row budget-row${over ? " is-over" : ""}`} onClick={onOpen}>
        <ItemTile emoji={item.emoji} glyph={glyph} />
        <span className="row-body">
          <span className="budget-row-top">
            <span className="row-title row-title--strong">{item.name}</span>
            <span className="budget-left">{over ? `${fmt(-left)} over` : `${fmt(left)} left`}</span>
          </span>
          <span className="budget-bar" aria-hidden>
            <span style={{ width: `${Math.round(leftPct * 10) / 10}%` }} />
          </span>
          <span className="row-subtitle">
            {fmt(item.actual)} spent of {fmt(item.planned)}
            {item.link_type && item.link_id ? " · Linked" : ""}
          </span>
        </span>
        <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
      </Link>
    </li>
  );
}
