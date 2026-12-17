"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Caption, IconBtn, Meter, NavAction, Page, Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { BottomSheetSelect } from "@/components/ui/BottomSheetSelect";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useSync } from "@/lib/hooks/useSync";
import {
  useAddBudgetCategory,
  useAddBudgetItem,
  useDeleteBudgetItem,
  useUpdateBudgetItem,
  useUpdateBudgetTotal,
  useBudgetTemplateHeader,
  useEnsureBudgetRow,
  budgetKey,
  TEMPLATES_KEY,
} from "@/lib/hooks/useBudget";
import { categoryDataKey, getCategoryFromIDB } from "@/lib/hooks/useCategoryData";
import { getCategoryData } from "@/lib/actions/budget";
import type { BudgetTemplate } from "@/lib/budget-templates";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { useCarryBudget, useCarrySource } from "@/lib/hooks/useBudgetCarry";
import { stepPeriod } from "@/lib/budget/carry";
import { formatPeriodLabel, type ResolvedPeriod } from "@/lib/budget/period";
import { useCurrentPeriod, usePeriodNavigator } from "@/lib/hooks/useCurrentPeriod";
import { categoryTotals, notAssigned } from "@/lib/budget/assign";
import { amountToInput, formatAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { catVar, type CatKey } from "@/lib/theme/dataViz";
import { fitFontSize } from "@/lib/utils/fitText";
import BudgetEmptyState from "@/components/budget/BudgetEmptyState";
import { BudgetSetupSheet } from "@/components/budget/BudgetSetupSheet";
import { BudgetQuickSetup } from "@/components/budget/BudgetQuickSetup";
import { CategoryRing, categoryTone } from "@/components/budget/CategoryRing";
import { CategorySheet, type CategorySheetTarget } from "@/components/budget/CategorySheet";
import { useSyncCategoryAllocation } from "@/components/budget/useBudgetEdits";
import { readDraftPlan, type QuizDraft } from "@/lib/budget/quizDraft";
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
  templateId: string | null;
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

interface DraftItem {
  key: string;
  categoryId: string;
  name: string;
  amount: string;
}

/** A budget-creating action held while a new account picks its start day. */
export type BudgetCreateIntent =
  | { kind: "setup" }
  | { kind: "carry" }
  | { kind: "total"; amount: number };

interface BudgetPageProps {
  data: BudgetData;
  defaultMonth: number;
  defaultYear: number;
  /** Asks a never-chosen account for its start day before the first row is created. */
  startDayGate: StartDayGate<BudgetCreateIntent>;
  /** Tour sample data: no IDB reads or writes for its fake categories. */
  demo?: boolean;
}

/** `--row-color` for a category: its chosen colour, else the kit tone by position. */
function categoryPaint(color: string | null | undefined, index: number): { className: string; style?: CSSProperties } {
  if (color) return { className: "", style: { "--row-color": catVar(color as CatKey) } as CSSProperties };
  return { className: `tone-${categoryTone(index)}` };
}

export default function BudgetPage({ data, defaultMonth, defaultYear, startDayGate, demo = false }: BudgetPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const locale = def.locale;
  const qc = useQueryClient();
  const { isHydrated } = useSync();
  const addCategoryMutation = useAddBudgetCategory();
  const updateBudgetTotalMutation = useUpdateBudgetTotal();
  const addItemMutation = useAddBudgetItem();
  const updateItemMutation = useUpdateBudgetItem();
  const deleteItemMutation = useDeleteBudgetItem();
  const syncAllocation = useSyncCategoryAllocation();
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [isQuickSetupOpen, setIsQuickSetupOpen] = useState(false);
  const [setupMode, setSetupMode] = useState<
    "saveTemplate" | "editTemplate" | "editLinkedTemplate" | "updateTemplate"
  >("saveTemplate");
  const [setupTemplate, setSetupTemplate] = useState<BudgetTemplate | null>(null);
  // When no budget row exists yet, data.id is "" (a virtual empty budget). The
  // real row is created on the first write; resolvedId holds it for this session
  // until the refetched data.id catches up. Always prefer data.id when present.
  const [resolvedId, setResolvedId] = useState("");
  // Why the budget row could not be created (e.g. the period overlaps another
  // budget). Shown next to whichever action triggered it.
  const [ensureError, setEnsureError] = useState<{ at: "total" | "category"; message: string } | null>(null);
  const effectiveBudgetId = data.id || resolvedId;
  // No budget row yet ⇒ the next action creates one: a never-chosen account
  // picks its start day first (startDayGate), then the action resumes.
  const needsRow = !effectiveBudgetId;

  // A budget plan the onboarding quiz built but the user deferred ("Not now
  // — keep it for later"). Only relevant while no budget row exists yet.
  const [quizDraft, setQuizDraft] = useState<QuizDraft | null>(null);
  useEffect(() => {
     
    if (!data.id) setQuizDraft(readDraftPlan());
  }, [data.id]);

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

  // Categories-first quick setup — no server round trip to open, works offline
  // (the row is ensured lazily on save).
  const openSetup = useCallback(() => {
    haptic.light();
    void (async () => {
      if (needsRow && !(await startDayGate.request({ kind: "setup" }))) return;
      setIsQuickSetupOpen(true);
    })();
  }, [haptic, needsRow, startDayGate]);

  // Edit a custom template from the quick-setup picker.
  const openEditTemplateFromPicker = useCallback(
    (template: BudgetTemplate) => {
      haptic.light();
      setIsQuickSetupOpen(false);
      setSetupTemplate(template);
      setSetupMode("editTemplate");
      setIsSetupOpen(true);
    },
    [haptic]
  );

  // Capture the current cycle's budget as a new reusable template.
  const openSaveTemplate = useCallback(() => {
    haptic.light();
    setSetupTemplate(null);
    setSetupMode("saveTemplate");
    setIsSetupOpen(true);
  }, [haptic]);

  // Edit the linked template (template → budget: also syncs into this cycle).
  const openEditTemplate = useCallback(
    (template: BudgetTemplate) => {
      haptic.light();
      setSetupTemplate(template);
      setSetupMode("editLinkedTemplate");
      setIsSetupOpen(true);
    },
    [haptic]
  );

  // Push the (drifted) current budget into the existing template (budget → template).
  const openUpdateTemplate = useCallback(
    (template: BudgetTemplate) => {
      haptic.light();
      setSetupTemplate(template);
      setSetupMode("updateTemplate");
      setIsSetupOpen(true);
    },
    [haptic]
  );

  // One-tap carry for an empty cycle being viewed (auto-carry only ever runs
  // for the CURRENT cycle, in CarryController — peeked cycles need this tap).
  const carryMutation = useCarryBudget();
  const carrySource = useCarrySource(defaultMonth, defaultYear);
  const isEmpty = data.categories.length === 0 && data.totalBudget === 0;
  const runCarry = useCallback(() => {
    carryMutation.mutate(
      { month: defaultMonth, year: defaultYear, auto: false },
      { onSuccess: (r) => (r.carried ? haptic.success() : haptic.error()) }
    );
  }, [haptic, carryMutation, defaultMonth, defaultYear]);
  const handleCarry = useCallback(() => {
    haptic.light();
    void (async () => {
      if (needsRow && !(await startDayGate.request({ kind: "carry" }))) return;
      runCarry();
    })();
  }, [haptic, needsRow, startDayGate, runCarry]);

  // ─── Cycle picker ──────────────────────────────────────────────────────────

  const { period: currentPeriod, startDay, isLoading: periodLoading } = useCurrentPeriod();
  const nav = usePeriodNavigator();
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
  const periodLabel =
    periodOptions.find((o) => o.value === periodValue)?.label ?? `${MONTHS[defaultMonth - 1]} ${defaultYear}`;

  function pushPeriod(month: number, year: number) {
    router.push(`?month=${month}&year=${year}`);
  }

  // Prev/next walk budget cycles by DATE (never label arithmetic), so a label
  // absorbed into a stretched budget is skipped.
  async function stepMonth(delta: 1 | -1) {
    haptic.selection();
    const viewed = await nav.rangeFor({ month: defaultMonth, year: defaultYear });
    const next = await nav.step(viewed, delta);
    pushPeriod(next.month, next.year);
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
    if (intent.kind === "setup") setIsQuickSetupOpen(true);
    else if (intent.kind === "carry") runCarry();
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
      queryFn: async () => (await getCategoryFromIDB(cat.id)) ?? getCategoryData(cat.id),
      enabled: !demo,
    })),
  });

  const categories = data.categories.map((cat, index) => {
    const detail = categoryQueries[index]?.data ?? null;
    const items: BudgetItemRow[] = detail?.items ?? [];
    return {
      ...cat,
      color: detail?.color ?? cat.color ?? null,
      items,
      totals: categoryTotals(items),
      paint: categoryPaint(detail?.color ?? cat.color, index),
      loaded: !!categoryQueries[index]?.isSuccess,
      durableId: detail?.id ?? cat.id,
    };
  });
  const allItems = categories.flatMap((c) => c.items);

  // A category set up with only an allocation gets one starter item ("Item 1")
  // holding it, the first time it is shown — items carry the plan here. Once
  // per category (flag), never for tour data, and only once IDB is hydrated so
  // a half-pulled item list can't trigger it.
  const seedKey = categories
    .filter((c) => c.loaded && c.items.length === 0 && c.allocated > 0)
    .map((c) => `${c.durableId}:${c.allocated}`)
    .join("|");
  const seedStarter = useEffectEvent(() => {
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
    if (demo || !isHydrated || !seedKey) return;
    seedStarter();
  }, [demo, isHydrated, seedKey]);

  // ─── Selected category (?category=<id>) ────────────────────────────────────

  const categoryParam = searchParams.get("category");
  const selectedIndex = Math.max(
    0,
    categories.findIndex((c) => c.id === categoryParam || c.durableId === categoryParam),
  );
  const selected = categories[selectedIndex] ?? null;

  function selectCategory(id: string) {
    haptic.selection();
    const params = new URLSearchParams(searchParams.toString());
    params.set("category", id);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  // ─── Edit mode ─────────────────────────────────────────────────────────────

  const [editing, setEditing] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [totalText, setTotalText] = useState("");
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [categorySheet, setCategorySheet] = useState<CategorySheetTarget | null>(null);
  const touchedRef = useRef(new Set<string>());
  const pendingRef = useRef<Promise<unknown>[]>([]);
  const draftSeq = useRef(0);

  useEffect(() => {
    if (!editing) return;
    document.documentElement.classList.add("is-budget-editing");
    return () => document.documentElement.classList.remove("is-budget-editing");
  }, [editing]);

  const track = (promise: Promise<unknown>) => {
    pendingRef.current.push(promise.catch(() => haptic.error()));
  };

  function startEditing() {
    haptic.light();
    setAmounts({});
    setDrafts([]);
    setNewCategory(null);
    setTotalText(amountToInput(data.totalBudget, locale));
    touchedRef.current = new Set();
    pendingRef.current = [];
    setEditing(true);
  }

  function commitItemAmount(item: BudgetItemRow, categoryId: string) {
    const text = amounts[item.id];
    if (text === undefined) return;
    const planned = parseAmountInput(text, locale);
    if (planned === item.planned) return;
    touchedRef.current.add(categoryId);
    track(
      updateItemMutation.mutateAsync({
        itemId: item.id,
        updates: { planned_amount: planned },
        month: defaultMonth,
        year: defaultYear,
      }),
    );
  }

  function removeItem(item: BudgetItemRow, categoryId: string) {
    haptic.heavy();
    touchedRef.current.add(categoryId);
    setAmounts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    track(deleteItemMutation.mutateAsync({ itemId: item.id, month: defaultMonth, year: defaultYear }));
  }

  function addDraft(categoryId: string) {
    haptic.light();
    draftSeq.current += 1;
    const key = `draft-${draftSeq.current}`;
    setDrafts((prev) => [...prev, { key, categoryId, name: "", amount: "" }]);
    requestAnimationFrame(() => document.getElementById(`${key}-name`)?.focus({ preventScroll: false }));
  }

  const committedDrafts = useRef(new Set<string>());
  function commitDraft(draft: DraftItem) {
    const name = draft.name.trim();
    if (!name || committedDrafts.current.has(draft.key)) return;
    committedDrafts.current.add(draft.key);
    setDrafts((prev) => prev.filter((d) => d.key !== draft.key));
    touchedRef.current.add(draft.categoryId);
    haptic.success();
    track(
      addItemMutation.mutateAsync({
        categoryId: draft.categoryId,
        name,
        planned: parseAmountInput(draft.amount, locale),
        month: defaultMonth,
        year: defaultYear,
      }),
    );
  }

  function commitTotal() {
    const total = parseAmountInput(totalText, locale);
    if (total !== data.totalBudget) handleUpdateBudget(total);
  }

  const creatingCategory = useRef(false);
  async function commitNewCategory() {
    const name = newCategory?.trim();
    if (!name) {
      setNewCategory(null);
      return;
    }
    if (creatingCategory.current) return;
    creatingCategory.current = true;
    try {
      await createCategory(name);
    } finally {
      creatingCategory.current = false;
    }
  }

  async function createCategory(name: string) {
    setEnsureError(null);
    let budgetId: string;
    try {
      budgetId = await ensureBudgetId();
    } catch (err) {
      haptic.error();
      setEnsureError({ at: "category", message: err instanceof Error ? err.message : "Couldn't create the budget." });
      return;
    }
    try {
      await addCategoryMutation.mutateAsync({ budgetId, name, month: defaultMonth, year: defaultYear });
      haptic.success();
      setNewCategory(null);
    } catch {
      haptic.error();
    }
  }

  async function finishEditing() {
    // Blur first: a focused field (amount, new row, new category) commits
    // through its own onBlur; anything not focused was committed already.
    (document.activeElement as HTMLElement | null)?.blur?.();
    haptic.light();
    setDrafts([]);
    setNewCategory(null);
    setEditing(false);
    const pending = pendingRef.current;
    const touched = [...touchedRef.current];
    pendingRef.current = [];
    touchedRef.current = new Set();
    await Promise.allSettled(pending);
    await Promise.allSettled(touched.map((id) => syncAllocation(id, defaultMonth, defaultYear)));
    setAmounts({});
  }

  // Live numbers: stored plan with this session's typed amounts and new rows on top.
  const editTotal = editing ? parseAmountInput(totalText, locale) : data.totalBudget;
  const plannedOf = (item: BudgetItemRow) =>
    amounts[item.id] !== undefined ? parseAmountInput(amounts[item.id], locale) : item.planned;
  const draftPlans = drafts.map((d) => ({ planned: parseAmountInput(d.amount, locale) }));
  const liveUnassigned = notAssigned(editTotal, [
    ...allItems.map((i) => ({ planned: plannedOf(i) })),
    ...draftPlans,
  ]);

  // ─── View numbers ──────────────────────────────────────────────────────────

  const unassigned = notAssigned(data.totalBudget, allItems);
  const assigned = data.totalBudget - unassigned;
  const overAssigned = unassigned < 0;
  const assignedShare = data.totalBudget > 0 ? assigned / data.totalBudget : assigned > 0 ? 1 : 0;
  const hasCategories = data.categories.length > 0;

  const amountKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };

  return (
    <Page tabbed className={editing ? "budget is-editing" : "budget"}>
      <h1 className="visually-hidden">Budget</h1>
      <header className="budget-topbar">
        <div className="budget-period">
          {!editing && (
            <IconBtn
              icon="solar:alt-arrow-left-linear"
              label="Previous cycle"
              size="sm"
              plain
              onClick={() => void stepMonth(-1)}
            />
          )}
          <BottomSheetSelect
            id="budget-period-picker"
            title="Choose cycle"
            options={periodOptions}
            value={periodValue}
            disabled={editing}
            onChange={(val) => {
              const [y, m] = val.split("-").map(Number);
              pushPeriod(m, y);
            }}
            className="budget-month-button"
          />
          {!editing && (
            <IconBtn
              icon="solar:alt-arrow-right-linear"
              label="Next cycle"
              size="sm"
              plain
              onClick={() => void stepMonth(1)}
            />
          )}
        </div>
        {hasCategories && (
          <NavAction
            id="add-category-inline"
            bold={editing}
            onClick={() => (editing ? void finishEditing() : startEditing())}
          >
            {editing ? "Done" : "Edit"}
          </NavAction>
        )}
      </header>

      {!editing ? (
        <>
          <section className="section budget-plan-section">
            <div
              id="budget-hero-section"
              className={`card budget-plan-card${overAssigned ? " is-over" : ""}`}
              aria-label="Budget plan"
            >
              <div className="budget-plan-row">
                <div>
                  <span className="budget-key">Budget</span>
                  <TotalField value={data.totalBudget} locale={locale} onSave={handleUpdateBudget} />
                </div>
                <div className="budget-plan-end">
                  <span className="budget-key">{overAssigned ? "Over-assigned" : "Not assigned"}</span>
                  <span
                    className="budget-big"
                    style={{ fontSize: fitFontSize(fmt(Math.abs(unassigned)), 20, 13, 9) }}
                  >
                    {fmt(Math.abs(unassigned))}
                  </span>
                </div>
              </div>
              <div id="budget-spend-meter">
                <Meter value={assignedShare} label="Assigned" />
              </div>
              <p className="budget-plan-foot">
                {fmt(assigned)} assigned to {allItems.length} {allItems.length === 1 ? "item" : "items"}
              </p>
              {totalError && (
                <p className="budget-plan-error" role="alert">
                  {totalError}
                </p>
              )}
            </div>
          </section>

          {!hasCategories ? (
            <section className="section">
              <BudgetEmptyState
                onSetup={openSetup}
                periodLabel={periodLabel}
                carrySourceLabel={isEmpty ? carrySource.data?.label ?? null : null}
                onCarry={handleCarry}
              />
            </section>
          ) : (
            <>
              <section className="section" id="budget-categories-header">
                <div className="cat-cards" role="group" aria-label="Categories">
                  {categories.map((cat, i) => {
                    const { planned, spent, left, leftShare } = cat.totals;
                    const over = planned > 0 && left < 0;
                    const spentText = fmt(spent);
                    const leftText = planned === 0 ? "No budget" : over ? `${fmt(-left)} over` : `/ ${fmt(left)} left`;
                    return (
                      <button
                        key={cat.id}
                        id={i === 0 ? "budget-category-row-0" : undefined}
                        type="button"
                        className={`cat-card ${cat.paint.className}${over ? " is-over" : ""}`}
                        style={cat.paint.style}
                        aria-pressed={i === selectedIndex}
                        aria-label={`${cat.name}: ${spentText} spent, ${leftText.replace(/^\/ /, "")}`}
                        onClick={() => selectCategory(cat.id)}
                      >
                        <CategoryRing leftShare={leftShare} over={over}>
                          <span className="cat-card-tile row-icon">
                            <Icon name={categoryIcon(cat.icon, cat.name)} />
                          </span>
                        </CategoryRing>
                        <span className="cat-card-name">{cat.name}</span>
                        <span className="cat-card-spent" style={{ fontSize: fitFontSize(spentText, 20, 12, 9) }}>
                          {spentText}
                        </span>
                        <span className="cat-card-left">{leftText}</span>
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
                      <li className="budget-empty-row">No items yet. Tap Edit to add one.</li>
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
        </>
      ) : (
        <div className="budget-editor">
          <section className="section budget-total-edit">
            <label className="card budget-total-card" htmlFor="budget-total-input">
              <span className="budget-key">Budget · {periodLabel}</span>
              <span className="budget-total-amount">
                <CurrencySymbol className="budget-total-symbol" />
                <input
                  id="budget-total-input"
                  className="budget-total-input"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={totalText}
                  style={{ fontSize: fitFontSize(totalText || "0", 44, 22, 9) }}
                  onChange={(e) => setTotalText(formatAmountInput(e.target.value, locale))}
                  onBlur={commitTotal}
                  onKeyDown={amountKeyDown}
                />
              </span>
              <span className="budget-total-hint">Your total for the cycle. Items below are assigned from it.</span>
              {totalError && (
                <span className="budget-plan-error" role="alert">
                  {totalError}
                </span>
              )}
            </label>
          </section>

          {categories.map((cat) => {
            const catDrafts = drafts.filter((d) => d.categoryId === cat.id);
            const sum =
              cat.items.reduce((s, i) => s + plannedOf(i), 0) +
              catDrafts.reduce((s, d) => s + parseAmountInput(d.amount, locale), 0);
            const glyph = categoryIcon(cat.icon, cat.name);
            return (
              <section className="section" key={cat.id}>
                <div className="section-head section-head--caption">
                  <h2 className="section-caption">
                    <button
                      type="button"
                      className="budget-cat-edit"
                      aria-label={`Edit category ${cat.name}`}
                      onClick={() => {
                        haptic.light();
                        setCategorySheet({
                          id: cat.durableId,
                          name: cat.name,
                          icon: cat.icon ?? null,
                          color: (cat.color as CatKey | null) ?? null,
                          itemCount: cat.items.length,
                        });
                      }}
                    >
                      <span>{cat.name}</span>
                      <Icon name="solar:pen-linear" />
                    </button>
                  </h2>
                  <span className="section-meta">{fmt(sum)}</span>
                </div>
                <ul className="list">
                  {cat.items.map((item) => (
                    <li key={item.id} className={`budget-edit-row ${cat.paint.className}`} style={cat.paint.style}>
                      <button
                        type="button"
                        className="budget-remove"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeItem(item, cat.durableId)}
                      >
                        <Icon name="solar:minus-circle-bold" />
                      </button>
                      <ItemTile emoji={item.emoji} glyph={glyph} />
                      <span className="row-title budget-edit-name">{item.name}</span>
                      <input
                        className="budget-amount-input"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-label={`${item.name} planned amount`}
                        value={amounts[item.id] ?? amountToInput(item.planned, locale)}
                        onChange={(e) => {
                          const text = formatAmountInput(e.target.value, locale);
                          setAmounts((prev) => ({ ...prev, [item.id]: text }));
                        }}
                        onBlur={() => commitItemAmount(item, cat.durableId)}
                        onKeyDown={amountKeyDown}
                      />
                    </li>
                  ))}
                  {catDrafts.map((draft) => (
                    <li
                      key={draft.key}
                      className={`budget-edit-row ${cat.paint.className}`}
                      style={cat.paint.style}
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commitDraft(draft);
                      }}
                    >
                      <button
                        type="button"
                        className="budget-remove"
                        aria-label="Discard new item"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setDrafts((prev) => prev.filter((d) => d.key !== draft.key))}
                      >
                        <Icon name="solar:minus-circle-bold" />
                      </button>
                      <ItemTile glyph="solar:tag-bold" />
                      <input
                        id={`${draft.key}-name`}
                        className="budget-name-input"
                        placeholder="Item name"
                        maxLength={40}
                        aria-label="New item name"
                        autoComplete="off"
                        value={draft.name}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((d) => (d.key === draft.key ? { ...d, name: e.target.value } : d)),
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") document.getElementById(`${draft.key}-amount`)?.focus();
                        }}
                      />
                      <input
                        id={`${draft.key}-amount`}
                        className="budget-amount-input"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-label="New item planned amount"
                        value={draft.amount}
                        onChange={(e) => {
                          const text = formatAmountInput(e.target.value, locale);
                          setDrafts((prev) => prev.map((d) => (d.key === draft.key ? { ...d, amount: text } : d)));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitDraft({ ...draft, amount: e.currentTarget.value });
                        }}
                      />
                    </li>
                  ))}
                  <li>
                    <button type="button" className="row budget-add" onClick={() => addDraft(cat.id)}>
                      <span className="budget-add-icon">
                        <Icon name="solar:add-circle-linear" />
                      </span>
                      <span className="row-title">Add item</span>
                    </button>
                  </li>
                </ul>
              </section>
            );
          })}

          <section className="section">
            <ul className="list">
              {newCategory === null ? (
                <li>
                  <button
                    type="button"
                    className="row budget-add"
                    onClick={() => {
                      haptic.light();
                      addCategoryMutation.reset();
                      setEnsureError(null);
                      setNewCategory("");
                      requestAnimationFrame(() => document.getElementById("budget-new-category")?.focus());
                    }}
                  >
                    <span className="budget-add-icon budget-add-icon--flush">
                      <Icon name="solar:widget-add-linear" />
                    </span>
                    <span className="row-title">Add category</span>
                  </button>
                </li>
              ) : (
                <li className="budget-edit-row">
                  <span className="budget-add-icon budget-add-icon--flush" aria-hidden>
                    <Icon name="solar:widget-add-linear" />
                  </span>
                  <input
                    id="budget-new-category"
                    className="budget-name-input"
                    placeholder="Category name, e.g. Groceries"
                    maxLength={40}
                    autoComplete="off"
                    aria-label="New category name"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    onBlur={() => void commitNewCategory()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void commitNewCategory();
                      if (e.key === "Escape") setNewCategory(null);
                    }}
                  />
                </li>
              )}
            </ul>
            {(ensureError?.at === "category" || addCategoryMutation.isError) && (
              <p className="section-footer budget-plan-error" role="alert">
                {ensureError?.at === "category"
                  ? ensureError.message
                  : addCategoryMutation.error instanceof Error
                    ? addCategoryMutation.error.message
                    : "Couldn't create the category right now."}
              </p>
            )}
          </section>

          {!demo && (
            <section className="section">
              <h2 className="section-caption">Template</h2>
              <TemplateControl
                budgetId={effectiveBudgetId}
                templateId={data.templateId}
                onSaveTemplate={openSaveTemplate}
                onEditTemplate={openEditTemplate}
                onUpdateTemplate={openUpdateTemplate}
              />
            </section>
          )}

          <div
            className={`budget-edit-bar${liveUnassigned < 0 ? " is-over" : liveUnassigned === 0 ? " is-zero" : ""}`}
            role="status"
          >
            <span>{liveUnassigned < 0 ? "Over-assigned" : "Not assigned"}</span>
            <b>{fmt(Math.abs(liveUnassigned))}</b>
          </div>
        </div>
      )}

      <CategorySheet
        category={categorySheet}
        month={defaultMonth}
        year={defaultYear}
        onClose={() => setCategorySheet(null)}
      />

      <BudgetQuickSetup
        isOpen={isQuickSetupOpen}
        onClose={() => setIsQuickSetupOpen(false)}
        budgetId={effectiveBudgetId}
        month={defaultMonth}
        year={defaultYear}
        onEditTemplate={openEditTemplateFromPicker}
        initialDraft={data.id ? null : quizDraft}
        onDone={() => {
          qc.invalidateQueries({ queryKey: budgetKey(defaultMonth, defaultYear) });
          qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
        }}
      />

      <BudgetSetupSheet
        isOpen={isSetupOpen}
        onClose={() => setIsSetupOpen(false)}
        mode={setupMode}
        linkedTemplate={setupTemplate}
        budgetId={effectiveBudgetId}
        existingTotalBudget={data.totalBudget}
        onDone={() => {
          qc.invalidateQueries({ queryKey: budgetKey(defaultMonth, defaultYear) });
          qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
          qc.invalidateQueries({ queryKey: TEMPLATES_KEY });
          qc.invalidateQueries({ queryKey: ["budgetDriftItems", effectiveBudgetId] });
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

/** Planning-card total: tap to type a new total, Enter/blur saves. */
function TotalField({ value, locale, onSave }: { value: number; locale: string; onSave: (v: number) => void }) {
  const fmt = useFormatCurrency();
  const haptic = useHaptic();
  const [text, setText] = useState<string | null>(null);
  const label = fmt(value);

  if (text === null) {
    return (
      <button
        type="button"
        className="budget-big"
        style={{ fontSize: fitFontSize(label, 26, 15, 9) }}
        aria-label={`Budget total ${label}. Tap to change`}
        onClick={() => {
          haptic.light();
          setText(amountToInput(value, locale));
        }}
      >
        {label}
      </button>
    );
  }

  const save = () => {
    const next = parseAmountInput(text, locale);
    setText(null);
    if (next !== value) {
      haptic.success();
      onSave(next);
    }
  };

  return (
    <input
      className="budget-total-inline"
      inputMode="decimal"
      autoComplete="off"
      autoFocus
      aria-label="Budget total"
      placeholder="0"
      value={text}
      onChange={(e) => setText(formatAmountInput(e.target.value, locale))}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(null);
      }}
    />
  );
}

// ─── Template control (edit mode) ─────────────────────────────────────────────

interface TemplateControlProps {
  budgetId: string;
  templateId: string | null;
  onSaveTemplate: () => void;
  onEditTemplate: (t: BudgetTemplate) => void;
  onUpdateTemplate: (t: BudgetTemplate) => void;
}

function TemplateControl({
  budgetId,
  templateId,
  onSaveTemplate,
  onEditTemplate,
  onUpdateTemplate,
}: TemplateControlProps) {
  const haptic = useHaptic();
  const [driftedOpen, setDriftedOpen] = useState(false);
  const { template, isCustom, isDeleted, drifted, isLoading } =
    useBudgetTemplateHeader({ budgetId, templateId });

  const tile = (
    <span className="row-icon tone-indigo">
      <Icon name="solar:bookmark-bold" />
    </span>
  );

  // Not linked (or the linked custom template was deleted) → offer to save one.
  if (!templateId || isDeleted) {
    return (
      <ul className="list">
        <li>
          <button type="button" className="row" onClick={onSaveTemplate}>
            {tile}
            <span className="row-body">
              <span className="row-title">Save as template</span>
              <span className="row-subtitle">Reuse this plan in another cycle</span>
            </span>
            <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
          </button>
        </li>
      </ul>
    );
  }

  // Resolving the name/drift — hold a stable placeholder to avoid flicker.
  if (!template || isLoading) {
    return (
      <ul className="list">
        <li>
          <div className="row" aria-busy="true">
            {tile}
            <span className="row-body">
              <span className="row-title muted">Template</span>
            </span>
          </div>
        </li>
      </ul>
    );
  }

  // Linked + clean → name, with an edit affordance for custom templates.
  if (!drifted) {
    return (
      <ul className="list">
        <li>
          {isCustom ? (
            <button type="button" className="row" onClick={() => onEditTemplate(template)}>
              {tile}
              <span className="row-body">
                <span className="row-title">{template.name}</span>
                <span className="row-subtitle">Linked template · tap to edit</span>
              </span>
              <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
            </button>
          ) : (
            <div className="row">
              {tile}
              <span className="row-body">
                <span className="row-title">{template.name}</span>
                <span className="row-subtitle">Linked template</span>
              </span>
            </div>
          )}
        </li>
      </ul>
    );
  }

  // Linked + drifted → tap opens the update / save-as-new choice.
  return (
    <>
      <ul className="list">
        <li>
          <button
            type="button"
            className="row"
            onClick={() => {
              haptic.light();
              setDriftedOpen(true);
            }}
          >
            {tile}
            <span className="row-body">
              <span className="row-title">{template.name}</span>
              <span className="row-subtitle">Changed since you applied it</span>
            </span>
            <span className="chip chip--warning">Modified</span>
            <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
          </button>
        </li>
      </ul>

      <Sheet
        open={driftedOpen}
        onOpenChange={setDriftedOpen}
        title="Budget changed"
        description={`You've changed this cycle since applying “${template.name}”. Keep your changes here, or sync them to the template.`}
        actions={
          <div className="btn-stack">
            {isCustom && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setDriftedOpen(false);
                  onUpdateTemplate(template);
                }}
              >
                Update “{template.name}”
              </button>
            )}
            {isCustom && (
              <button
                type="button"
                className="btn btn--tinted"
                onClick={() => {
                  setDriftedOpen(false);
                  onEditTemplate(template);
                }}
              >
                Edit template
              </button>
            )}
            <button
              type="button"
              className={isCustom ? "btn btn--plain" : "btn btn--primary"}
              onClick={() => {
                setDriftedOpen(false);
                onSaveTemplate();
              }}
            >
              Save as new template
            </button>
          </div>
        }
      />
    </>
  );
}
