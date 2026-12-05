"use client";

import Link from "next/link";
import { HollySprig } from "@/components/festive/HollySprig";
import { useRouter } from "next/navigation";
import { Drawer } from "vaul";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { Receipt } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useRegisterQuickAction } from "@/lib/providers/QuickActionProvider";
import { ManualSpendSheet } from "@/components/dashboard/ManualSpendSheet";
import {
  useAddBudgetCategory,
  useUpdateBudgetTotal,
  useBudgetTemplateHeader,
  useEnsureBudgetRow,
  budgetKey,
  TEMPLATES_KEY,
} from "@/lib/hooks/useBudget";
import type { BudgetTemplate } from "@/lib/budget-templates";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { useCarryBudget, useCarrySource } from "@/lib/hooks/useBudgetCarry";
import { stepPeriod } from "@/lib/budget/carry";
import { formatPeriodLabel, type ResolvedPeriod } from "@/lib/budget/period";
import { useCurrentPeriod, usePeriodNavigator } from "@/lib/hooks/useCurrentPeriod";
import { BottomSheetSelect } from "@/components/ui/BottomSheetSelect";
import { CurrencyText } from "@/components/ui/CurrencyText";
import { InlineEditableNumber } from "@/components/ui/InlineEditableNumber";
import { Progress } from "@/components/ui/Progress";
import { Card } from "@/components/ui/Card";
import { resolveColor } from "@/lib/theme/dataViz";
import BudgetEmptyState from "@/components/budget/BudgetEmptyState";
import { BudgetSetupSheet } from "@/components/budget/BudgetSetupSheet";
import { BudgetQuickSetup } from "@/components/budget/BudgetQuickSetup";
import { readDraftPlan, type QuizDraft } from "@/lib/budget/quizDraft";
import { budgetMeter, OVER_SURFACE_STYLE } from "@/lib/budget/meter";
import type { StartDayGate } from "@/components/budget/useStartDayGate";

const DETAIL_HINT_KEY = "allocat-budget-detail-hint-dismissed";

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
 * Rolling window for the month picker: 12 budget cycles back through 3 forward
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
}

export default function BudgetPage({ data, defaultMonth, defaultYear, startDayGate }: BudgetPageProps) {
  const router = useRouter();
  const haptic = useHaptic();
  const qc = useQueryClient();
  const addCategoryMutation = useAddBudgetCategory();
  const updateBudgetTotalMutation = useUpdateBudgetTotal();
  const addCategoryInputRef = useRef<HTMLInputElement>(null);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [isQuickSetupOpen, setIsQuickSetupOpen] = useState(false);
  const [setupMode, setSetupMode] = useState<
    "saveTemplate" | "editTemplate" | "editLinkedTemplate" | "updateTemplate"
  >("saveTemplate");
  const [setupTemplate, setSetupTemplate] = useState<BudgetTemplate | null>(null);
  const [spendOpen, setSpendOpen] = useState(false);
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!data.id) setQuizDraft(readDraftPlan());
  }, [data.id]);

  // One-line hint replacing any tutorial — dismissible, persisted locally.
  // Defaults to hidden until the localStorage check runs, avoiding a flash.
  const [detailHintDismissed, setDetailHintDismissed] = useState(true);
  useEffect(() => {
    setDetailHintDismissed(localStorage.getItem(DETAIL_HINT_KEY) === "1");
  }, []);
  const dismissDetailHint = useCallback(() => {
    localStorage.setItem(DETAIL_HINT_KEY, "1");
    setDetailHintDismissed(true);
  }, []);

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

  // Capture the current month's budget as a new reusable template.
  const openSaveTemplate = useCallback(() => {
    haptic.light();
    setSetupTemplate(null);
    setSetupMode("saveTemplate");
    setIsSetupOpen(true);
  }, [haptic]);

  // Edit the linked template (template → budget: also syncs into this month).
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

  // Quick-action dock: log an expense against a budget item (when categories exist).
  const openSpend = useCallback(() => setSpendOpen(true), []);
  useRegisterQuickAction(
    data.categories.length > 0
      ? { id: "budget", label: "Log expense", icon: Receipt, onTrigger: openSpend }
      : null,
  );

  // One-tap carry for an empty month being viewed (auto-carry only ever runs
  // for the CURRENT month, in CarryController — peeked months need this tap).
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

  const totalAllocated = data.categories.reduce((s, c) => s + c.allocated, 0);
  const totalSpent = data.categories.reduce((s, c) => s + c.spent, 0);
  const leftOfBudget = data.totalBudget - totalSpent;
  const overspent = leftOfBudget < 0;
  const unallocatedBudget = data.totalBudget - totalAllocated;
  const totalMeter = budgetMeter(totalSpent, data.totalBudget);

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

  useEffect(() => {
    if (!isAddCategoryOpen) return;
    const timer = window.setTimeout(() => addCategoryInputRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [isAddCategoryOpen]);

  function openAddCategory() {
    addCategoryMutation.reset();
    setEnsureError(null);
    haptic.light();
    setIsAddCategoryOpen(true);
  }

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

  async function handleCreateCategory(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const name = newCategoryName.trim();
    if (!name || addCategoryMutation.isPending) return;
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
      const category = await addCategoryMutation.mutateAsync({
        budgetId,
        name,
        month: defaultMonth,
        year: defaultYear,
      });
      haptic.success();
      setIsAddCategoryOpen(false);
      setNewCategoryName("");
      router.push(`/budget/${category.id}`);
    } catch {
      haptic.error();
    }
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

  const addCategoryError = addCategoryMutation.isError
    ? addCategoryMutation.error instanceof Error
      ? addCategoryMutation.error.message
      : "Couldn't create the category right now."
    : null;

  const budgetTotalError = updateBudgetTotalMutation.isError
    ? updateBudgetTotalMutation.error instanceof Error
      ? updateBudgetTotalMutation.error.message
      : "Couldn't update the total budget right now."
    : null;

  return (
    <>
      <div className="px-4 pt-4 flex flex-col gap-3">
        {/* Header */}
        <div className="flex items-center justify-between px-1 pt-1">
          <div>
            <h1 className="font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-foreground">
              Budget
              <HollySprig className="ml-1.5" />
            </h1>
            <p className="text-[11px] font-medium text-muted-foreground mt-1">
              {data.categories.length} {data.categories.length === 1 ? "category" : "categories"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => void stepMonth(-1)}
              className="flex h-[38px] w-[34px] items-center justify-center rounded-xl border border-border bg-card text-muted-foreground active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined text-[18px] leading-none">
                chevron_left
              </span>
            </button>
            <BottomSheetSelect
              title="Select Month"
              options={periodOptions}
              value={`${defaultYear}-${defaultMonth}`}
              onChange={(val) => {
                const [y, m] = val.split("-").map(Number);
                pushPeriod(m, y);
              }}
              className="flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-[12px] font-bold text-foreground"
            />
            <button
              type="button"
              aria-label="Next month"
              onClick={() => void stepMonth(1)}
              className="flex h-[38px] w-[34px] items-center justify-center rounded-xl border border-border bg-card text-muted-foreground active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined text-[18px] leading-none">
                chevron_right
              </span>
            </button>
          </div>
        </div>

        {/* Summary card */}
        <Card id="budget-hero-section" style={overspent ? OVER_SURFACE_STYLE : undefined}>
          <div id="budget-spend-meter">
            <div className="flex justify-between items-end">
              <div>
                <span className="t-label text-muted-foreground">
                  {overspent ? "Over" : "Left to spend"}
                </span>
                <div
                  className="figure text-[32px] mt-1"
                  style={{ color: overspent ? "var(--neg)" : "var(--foreground)" }}
                >
                  <CurrencyText value={Math.abs(leftOfBudget)} />
                </div>
              </div>
              <div className="text-right">
                <span className="t-label text-muted-foreground">Budget</span>
                <div className="figure text-[16px] mt-1 text-foreground">
                  <InlineEditableNumber value={data.totalBudget} onSave={handleUpdateBudget} />
                </div>
              </div>
            </div>
            {(ensureError?.at === "total" || budgetTotalError) && (
              <p role="alert" className="mt-2 text-[11px] text-neg text-right">
                {ensureError?.at === "total" ? ensureError.message : budgetTotalError}
              </p>
            )}
            <div id="budget-tick-ruler" className="mt-3.5">
              <Progress value={totalMeter.leftPct} state={totalMeter.state} />
            </div>
            <div className="text-[11px] font-semibold text-muted-foreground mt-2.5">
              {overspent ? "Budget used up" : `${Math.round(totalMeter.leftPct)}% left`} ·{" "}
              <span className="text-foreground">
                <CurrencyText value={totalSpent} /> spent
              </span>
            </div>
            {unallocatedBudget !== 0 && (
              <div
                className={`text-[11px] font-semibold mt-1 ${
                  unallocatedBudget < 0 ? "text-neg" : "text-muted-foreground"
                }`}
              >
                <CurrencyText value={Math.abs(unallocatedBudget)} />{" "}
                {unallocatedBudget < 0 ? "over-allocated" : "not allocated yet"}
              </div>
            )}
          </div>
        </Card>

        {/* Categories header */}
        <div id="budget-categories-header" className="flex items-center justify-between px-1 mt-1">
          <span className="font-display text-[15px] font-bold text-foreground">
            Categories · {data.categories.length}
          </span>
          <div className="flex items-center gap-4">
            {/* When empty, the empty-state primary CTA drives setup — keep this
                header link low-key so it doesn't compete. ＋New is the accent
                action only once categories exist. */}
            {data.categories.length > 0 && (
              <TemplateControl
                budgetId={effectiveBudgetId}
                templateId={data.templateId}
                onSaveTemplate={openSaveTemplate}
                onEditTemplate={openEditTemplate}
                onUpdateTemplate={openUpdateTemplate}
              />
            )}
            {/* While empty, the empty-state card owns both CTAs — don't duplicate
                "Add manually" here. ＋New only appears once categories exist. */}
            {data.categories.length > 0 && (
              <button
                id="add-category-inline"
                type="button"
                onClick={openAddCategory}
                className="flex items-center gap-1 text-[13px] font-bold text-foreground"
              >
                <span className="text-accent-strong text-base leading-none">＋</span>New
              </button>
            )}
          </div>
        </div>

        {/* Category list */}
        {data.categories.length === 0 ? (
          <BudgetEmptyState
            onSetup={openSetup}
            carrySourceLabel={isEmpty ? carrySource.data?.label ?? null : null}
            onCarry={handleCarry}
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {data.categories.map((cat, i) => {
              const meter = budgetMeter(cat.spent, cat.allocated);
              const isOver = meter.over;
              const isPending = cat.id.startsWith("temp_");
              return (
                <Link
                  key={cat.id}
                  id={i === 0 ? "budget-category-row-0" : undefined}
                  href={isPending ? "#" : `/budget/${cat.id}`}
                  onClick={(e) => {
                    if (isPending) { e.preventDefault(); haptic.error(); return; }
                    haptic.selection();
                  }}
                  aria-disabled={isPending}
                  className={`block active:scale-[0.99] transition-transform ${isPending ? "opacity-60 cursor-progress" : ""}`}
                >
                  <Card compact className="flex items-center gap-3" style={isOver ? OVER_SURFACE_STYLE : undefined}>
                    <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-tile text-[17px]">
                      {cat.icon || "📁"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-baseline gap-2">
                        <span className="text-[14px] font-bold text-foreground truncate">
                          {cat.name}
                          <span className="text-[11px] font-medium text-muted-foreground"> · {cat.subtitle}</span>
                        </span>
                        {/* Money left is the number that matters here, not money spent. */}
                        <span className="figure text-[13px] shrink-0">
                          {isOver ? (
                            <span className="text-neg">
                              <CurrencyText value={cat.spent - cat.allocated} /> over
                            </span>
                          ) : (
                            <span className="text-foreground">
                              <CurrencyText value={cat.allocated - cat.spent} /> left
                            </span>
                          )}
                          <span className="text-muted-foreground"> of <CurrencyText value={cat.allocated} /></span>
                        </span>
                      </div>
                      <Progress
                        className="mt-2 h-1.5"
                        value={meter.leftPct}
                        state={meter.state}
                        color={meter.state === "normal" ? resolveColor({ id: cat.id, color: cat.color }) : undefined}
                      />

                    </div>
                  </Card>
                </Link>
              );
            })}

            {!detailHintDismissed && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border-[1.5px] border-dashed border-border px-4 py-3">
                <span className="text-[12px] text-muted-foreground">
                  Tap a category to plan the details - optional
                </span>
                <button
                  type="button"
                  onClick={dismissDetailHint}
                  aria-label="Dismiss hint"
                  className="text-muted-foreground shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      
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

      <Drawer.Root repositionInputs={false}
        open={isAddCategoryOpen}
        onOpenChange={(open) => {
          setIsAddCategoryOpen(open);
          if (!open) {
            addCategoryMutation.reset();
            setNewCategoryName("");
          }
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/50 z-40" />
          <Drawer.Content
            aria-describedby="add-category-description"
            className="fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-sheet bg-card focus:outline-none sheet-3q"
          >
            <div className="flex justify-center pt-3 pb-1 shrink-0">
              <div className="w-9 h-1 bg-border rounded-full" />
            </div>

            <form onSubmit={handleCreateCategory} className="flex flex-col min-h-0 flex-1">
              <div className="px-6 py-4 shrink-0">
                <Drawer.Title className="font-display text-[20px] font-bold tracking-[-0.02em] text-foreground">
                  Add category
                </Drawer.Title>
                <p id="add-category-description" className="mt-1 text-[13px] text-muted-foreground">
                  Start with a name. Set the icon, allocation, and items after.
                </p>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-2 space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="new-category-name"
                    className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground"
                  >
                    Category name
                  </label>
                  <input
                    ref={addCategoryInputRef}
                    id="new-category-name"
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Groceries"
                    className="w-full bg-card border border-border rounded-[13px] px-4 py-3 text-sm font-medium text-foreground outline-none transition-colors focus:border-[var(--accent-strong)] focus:ring-2 focus:ring-[var(--accent)]/40"
                  />
                </div>

                {(ensureError?.at === "category" || addCategoryMutation.isError) && (
                  <p role="alert" className="text-[11px] font-medium text-neg">
                    {ensureError?.at === "category" ? ensureError.message : addCategoryError}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3 px-6 pt-2 pb-10 shrink-0">
                <button
                  type="submit"
                  disabled={!newCategoryName.trim() || addCategoryMutation.isPending}
                  className="w-full h-[48px] rounded-pill bg-[var(--pill)] text-[var(--pill-foreground)] text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all"
                >
                  {addCategoryMutation.isPending ? "Creating..." : "Create category"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddCategoryOpen(false)}
                  className="w-full h-[48px] rounded-pill bg-muted text-foreground text-sm font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Quick-log expense sheet (opened from the dock button) */}
      <ManualSpendSheet open={spendOpen} onOpenChange={setSpendOpen} />
    </>
  );
}

// ─── State-aware template control (categories header) ─────────────────────────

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

  // Not linked (or the linked custom template was deleted) → offer to save one.
  if (!templateId || isDeleted) {
    return (
      <button
        type="button"
        onClick={onSaveTemplate}
        className="flex items-center gap-1 text-[13px] font-bold text-muted-foreground"
        aria-label="Save current budget as template"
      >
        <span className="material-symbols-outlined text-base leading-none">
          bookmark_add
        </span>
        Template
      </button>
    );
  }

  // Resolving the name/drift — hold a stable placeholder to avoid flicker.
  if (!template || isLoading) {
    return (
      <span className="flex items-center gap-1 text-[13px] font-bold text-muted-foreground opacity-60">
        <span className="material-symbols-outlined text-base leading-none">
          bookmark
        </span>
        Template
      </span>
    );
  }

  // Linked + clean → name, with an edit affordance for custom templates.
  if (!drifted) {
    const chip = (
      <span className="flex items-center gap-1 text-[13px] font-bold text-foreground max-w-[140px]">
        <span className="material-symbols-outlined text-base leading-none text-accent-strong">
          bookmark
        </span>
        <span className="truncate">{template.name}</span>
      </span>
    );
    if (!isCustom) return chip;
    return (
      <button
        type="button"
        onClick={() => onEditTemplate(template)}
        className="flex items-center gap-1"
        aria-label={`Edit template ${template.name}`}
      >
        {chip}
        <span className="material-symbols-outlined text-[15px] leading-none text-muted-foreground">
          edit
        </span>
      </button>
    );
  }

  // Linked + drifted → tap opens the update / save-as-new choice.
  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptic.light();
          setDriftedOpen(true);
        }}
        className="flex items-center gap-1 text-[13px] font-bold text-foreground max-w-[160px]"
        aria-label={`Template ${template.name} modified - tap for options`}
      >
        <span className="material-symbols-outlined text-base leading-none text-accent-strong">
          bookmark
        </span>
        <span className="truncate">{template.name}</span>
        {/* Quiet drift indicator — details live in the tap-through drawer. */}
        <span
          className="size-1.5 rounded-full bg-amber-500 shrink-0"
          aria-hidden
        />
      </button>

      <Drawer.Root repositionInputs={false} open={driftedOpen} onOpenChange={setDriftedOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/50 z-40" />
          <Drawer.Content
            aria-describedby="template-drift-description"
            className="fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-sheet bg-card focus:outline-none"
          >
            <div className="flex justify-center pt-3 pb-1 shrink-0">
              <div className="w-9 h-1 bg-border rounded-full" />
            </div>
            <div className="px-6 py-4">
              <Drawer.Title className="font-display text-[20px] font-bold tracking-[-0.02em] text-foreground">
                Budget changed
              </Drawer.Title>
              <p
                id="template-drift-description"
                className="mt-1 text-[13px] text-muted-foreground"
              >
                You&apos;ve tweaked this month since applying{" "}
                <span className="font-semibold text-foreground">
                  {template.name}
                </span>
                . Keep your changes here, or sync them to the template.
              </p>

              <div className="mt-5 flex flex-col gap-3 pb-8">
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      setDriftedOpen(false);
                      onUpdateTemplate(template);
                    }}
                    className="w-full h-[48px] rounded-pill bg-[var(--pill)] text-[var(--pill-foreground)] text-sm font-bold active:scale-[0.98] transition-all"
                  >
                    Update &ldquo;{template.name}&rdquo;
                  </button>
                )}
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      setDriftedOpen(false);
                      onEditTemplate(template);
                    }}
                    className="w-full h-[48px] rounded-pill bg-tile text-foreground text-sm font-semibold active:scale-[0.98] transition-all"
                  >
                    Edit template
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDriftedOpen(false);
                    onSaveTemplate();
                  }}
                  className="w-full h-[48px] rounded-pill bg-muted text-foreground text-sm font-semibold active:scale-[0.98] transition-all"
                >
                  Save as new template
                </button>
              </div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}
