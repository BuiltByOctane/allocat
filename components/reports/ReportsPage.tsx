"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { getBudgetFromIDB } from "@/lib/hooks/useBudget";
import { getBudgetView } from "@/lib/actions/budget";
import { useMonthlyReport, useSaveReportNotes } from "@/lib/hooks/useReports";
import { generateMonthlySummary } from "@/lib/actions/monthly-summary";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { Empty, IconBtn, NavBar, Page, PageHead } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { catVar, type CatKey } from "@/lib/theme/dataViz";
import { categoryTone } from "@/components/budget/CategoryRing";
import { fixedCategory } from "@/lib/budget/fixedCategories";
import { rangeForLabelIDB } from "@/lib/budget/periodIDB";
import {
  formatPeriodLabel,
  toISODate,
  type PeriodLabel,
  type PeriodRange,
} from "@/lib/budget/period";
import { useCurrentPeriod, usePeriodNavigator } from "@/lib/hooks/useCurrentPeriod";

interface CategorySummary {
  id: string;
  name: string;
  icon: string | null;
  /** Category palette key, when the user picked one. */
  color: string | null;
  /** Position in the budget (drives the fallback kit tone, as on Budget). */
  index: number;
  allocated: number;
  spent: number;
}

interface MerchantSummary {
  label: string;
  amount: number;
}

interface MonthSummary {
  budgetId: string | null;
  totalBudget: number;
  totalAllocated: number;
  totalSpent: number;
  categories: CategorySummary[];
  topMerchants: MerchantSummary[];
  /** Categorized (allocated) debit transactions this month. */
  txnCount: number;
  /** Still-pending (uncategorized) transactions this month. */
  pendingCount: number;
  /** Total amount of those still-pending transactions. */
  pendingAmount: number;
}

/** True when the cycle ended before today (finished budget cycle). */
function isPastPeriod(range: PeriodRange): boolean {
  return range.end < toISODate(new Date());
}

/** True when a txn timestamp's LOCAL date falls inside the cycle range. */
function inRange(iso: string, range: PeriodRange): boolean {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return false;
  const day = toISODate(d);
  return range.start <= day && day <= range.end;
}

function rangeKey(month: number, year: number) {
  return ["report-range", month, year] as const;
}

function summaryKey(month: number, year: number, range: PeriodRange | undefined) {
  return ["report-summary", month, year, range?.start, range?.end] as const;
}

/**
 * Compute the cycle summary from IDB (budget + categories + items + SMS
 * spend). Transactions are bucketed by the label's budget-cycle range.
 */
async function computeSummary(month: number, year: number, range: PeriodRange): Promise<MonthSummary> {
  let budget = await getBudgetFromIDB(month, year);
  if (!budget) {
    // IDB miss (new month / first open) — read-only fetch; never create a row
    // just by viewing a report.
    try {
      budget = await getBudgetView(month, year);
    } catch {
      budget = null;
    }
  }

  const db = getDB();

  // Colours aren't on the budget view; read them from the IDB category rows.
  const colorRows = budget ? await db.categories.bulkGet(budget.categories.map((c) => c.id)) : [];

  const categories: CategorySummary[] = budget
    ? budget.categories.map((c, index) => ({
        id: c.id,
        name: c.name,
        icon: c.icon ?? null,
        color: colorRows[index]?.color ?? null,
        index,
        allocated: Number(c.allocated),
        spent: Number(c.spent),
      }))
    : [];

  const totalAllocated = categories.reduce((s, c) => s + c.allocated, 0);
  const totalSpent = categories.reduce((s, c) => s + c.spent, 0);

  // Top spends from categorized transactions that occurred in this cycle.
  const txns = await db.sms_transactions
    .where("status")
    .equals("categorized")
    .toArray();

  const merchantTotals = new Map<string, number>();
  let txnCount = 0;
  for (const t of txns) {
    if (t.direction === "credit") continue;
    const when = t.occurred_at ?? t.created_at;
    if (!when) continue;
    if (!inRange(when, range)) continue;
    const amount = Number(t.amount ?? 0);
    if (!amount) continue;
    txnCount += 1;
    const label =
      t.label ||
      t.merchant_normalized ||
      t.merchant_raw ||
      "Other";
    merchantTotals.set(label, (merchantTotals.get(label) ?? 0) + amount);
  }

  // Pending (uncategorized) spends that occurred this cycle — drives the
  // "were all transactions allocated" line in the AI summary.
  const pendingTxns = await db.sms_transactions
    .where("status")
    .equals("pending")
    .toArray();
  let pendingCount = 0;
  let pendingAmount = 0;
  for (const t of pendingTxns) {
    if (t.direction === "credit") continue;
    const when = t.occurred_at ?? t.created_at;
    if (!when) continue;
    if (!inRange(when, range)) continue;
    pendingCount += 1;
    pendingAmount += Number(t.amount ?? 0);
  }

  const topMerchants: MerchantSummary[] = [...merchantTotals.entries()]
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  return {
    budgetId: budget?.id ?? null,
    totalBudget: budget ? Number(budget.totalBudget) : 0,
    totalAllocated,
    totalSpent,
    categories: categories.sort((a, b) => b.spent - a.spent),
    topMerchants,
    txnCount,
    pendingCount,
    pendingAmount,
  };
}

/** "Current / Finished / Upcoming cycle" under the month name. */
function cycleState(range: PeriodRange): { label: string; live: boolean } {
  const today = toISODate(new Date());
  if (range.end < today) return { label: "Finished cycle", live: false };
  if (range.start > today) return { label: "Upcoming cycle", live: false };
  return { label: "Current cycle", live: true };
}

/** `--row-color` for a category: its chosen colour, else the kit tone by position (Budget agrees). */
function categoryPaint(c: CategorySummary): { className?: string; style?: CSSProperties } {
  if (c.color && !fixedCategory(c.name)) return { style: { "--row-color": catVar(c.color as CatKey) } as CSSProperties };
  return { className: `tone-${categoryTone(c.index, c.name)}` };
}

const DONUT_R = 48;
const DONUT_STROKE = 10;
const DONUT_C = 2 * Math.PI * DONUT_R;

function Donut({ categories, totalSpent, label }: { categories: CategorySummary[]; totalSpent: number; label: string }) {
  // Round caps add stroke/2 at each end, so trim that plus a small gap per slice.
  const trim = categories.length > 1 ? DONUT_STROKE + 4 : 0;
  let offset = 0;
  const description = categories
    .map((c) => `${c.name} ${totalSpent > 0 ? Math.round((c.spent / totalSpent) * 100) : 0}%`)
    .join(", ");
  return (
    <svg className="report-donut" viewBox="0 0 120 120" role="img" aria-label={`Share of spending by category: ${description}`}>
      <circle className="donut-track" cx="60" cy="60" r={DONUT_R} strokeWidth={DONUT_STROKE} />
      {totalSpent > 0 &&
        categories.map((c) => {
          const length = (c.spent / totalSpent) * DONUT_C;
          const start = offset;
          offset += length;
          if (c.spent <= 0) return null;
          const visible = Math.max(0.01, length - trim);
          const paint = categoryPaint(c);
          return (
            <circle
              key={c.id}
              className={paint.className ? `donut-slice ${paint.className}` : "donut-slice"}
              style={paint.style}
              cx="60"
              cy="60"
              r={DONUT_R}
              strokeWidth={DONUT_STROKE}
              strokeDasharray={`${visible.toFixed(2)} ${(DONUT_C - visible).toFixed(2)}`}
              strokeDashoffset={(-(start + trim / 2)).toFixed(2)}
              transform="rotate(-90 60 60)"
            />
          );
        })}
      <text className="donut-value" x="60" y="61" textAnchor="middle" textLength={label.length > 9 ? 84 : undefined} lengthAdjust="spacingAndGlyphs">
        {label}
      </text>
      <text className="donut-caption" x="60" y="76" textAnchor="middle">
        spent
      </text>
    </svg>
  );
}

export default function ReportsPage() {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const { code: currencyCode } = useCurrency();

  // Default = the budget cycle containing today; null until the user steps.
  const { period: current, startDay, isLoading: periodLoading } = useCurrentPeriod();
  const nav = usePeriodNavigator();
  const [picked, setPicked] = useState<PeriodLabel | null>(null);
  const month = picked?.month ?? current.month;
  const year = picked?.year ?? current.year;
  const labelReady = picked !== null || !periodLoading;

  const { data: range } = useQuery({
    queryKey: rangeKey(month, year),
    queryFn: () => rangeForLabelIDB({ month, year }),
    enabled: labelReady,
  });

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: summaryKey(month, year, range),
    queryFn: () => computeSummary(month, year, range!),
    enabled: !!range,
  });
  const isLoading = !range || summaryLoading;

  const { data: report } = useMonthlyReport(month, year, { enabled: labelReady });
  const saveNotes = useSaveReportNotes();

  const [notes, setNotes] = useState("");
  const [savedHint, setSavedHint] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(false);

  // Grow the notes editor to fit its content (no inner scroll). CSS
  // `field-sizing: content` handles this natively on Chromium (the Android
  // WebView); the JS below is the fallback for browsers without it and keeps
  // the height correct on mount, month switch, and AI-generated fills.
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  function autosize(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }
  // Callback ref: fires when the textarea actually mounts, so the first sizing isn't missed.
  const setNotesRef = useCallback((el: HTMLTextAreaElement | null) => {
    notesRef.current = el;
    if (el) autosize(el);
  }, []);
  useLayoutEffect(() => {
    if (notesRef.current) autosize(notesRef.current);
  }, [notes]);

  // Sync the textarea with the loaded note when navigating between months or
  // when the saved note resolves. Render-time reconciliation (vs. an effect)
  // keeps the field in step without an extra paint.
  const periodSig = `${month}-${year}`;
  const [prevPeriodSig, setPrevPeriodSig] = useState(periodSig);
  const [prevNote, setPrevNote] = useState(report?.notes ?? "");
  const loadedNote = report?.notes ?? "";
  if (periodSig !== prevPeriodSig || loadedNote !== prevNote) {
    setPrevPeriodSig(periodSig);
    setPrevNote(loadedNote);
    setNotes(loadedNote);
    setSavedHint(false);
    setGenError(false);
  }

  // "October 2026" for start-day-1 calendar months, else "Oct 15 – Nov 14".
  const monthLabel = useMemo(
    () => (range ? formatPeriodLabel(range, startDay) : ""),
    [range, startDay],
  );
  const state = range ? cycleState(range) : null;

  // Step by DATE through budget cycles, so absorbed labels are skipped.
  async function shiftMonth(delta: 1 | -1) {
    haptic.light();
    const from = range ?? (await rangeForLabelIDB({ month, year }));
    const next = await nav.step(from, delta);
    setPicked({ month: next.month, year: next.year });
  }

  async function handleSave() {
    if (!summary?.budgetId) return;
    haptic.success();
    await saveNotes.mutateAsync({
      budgetId: summary.budgetId,
      month,
      year,
      notes: notes.trim(),
    });
    setSavedHint(true);
    setTimeout(() => setSavedHint(false), 2000);
  }

  async function handleGenerate() {
    if (!summary?.budgetId || generating) return;
    haptic.light();
    setGenerating(true);
    setGenError(false);
    try {
      const text = await generateMonthlySummary({
        currency: currencyCode,
        monthLabel,
        totalBudget: summary.totalBudget,
        totalAllocated: summary.totalAllocated,
        totalSpent: summary.totalSpent,
        txnCount: summary.txnCount,
        pendingCount: summary.pendingCount,
        pendingAmount: summary.pendingAmount,
        categories: summary.categories.map((c) => ({
          name: c.name,
          allocated: c.allocated,
          spent: c.spent,
        })),
        topMerchants: summary.topMerchants,
      });
      if (!text) {
        setGenError(true);
        return;
      }
      haptic.success();
      // Fill the field only — the user reviews and taps Save to persist.
      setNotes(text);
    } catch {
      setGenError(true);
    } finally {
      setGenerating(false);
    }
  }

  // AI recap is offered only for a finished month with a budget and an empty
  // note (a written summary means "no need"). Keeps the call rare and opt-in.
  const canGenerate =
    !!summary?.budgetId && !!range && isPastPeriod(range) && notes.trim().length === 0;

  const hasBudget = !!summary?.budgetId && summary.categories.length > 0;
  const categories = summary?.categories ?? [];
  const maxCatValue = Math.max(1, ...categories.map((c) => Math.max(c.allocated, c.spent)));
  const totalSpent = summary?.totalSpent ?? 0;
  const totalBudget = summary?.totalBudget ?? 0;
  const remaining = totalBudget - totalSpent;
  const used = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
  const topMerchants = summary?.topMerchants ?? [];
  const biggest = topMerchants[0]?.amount || 1;

  return (
    <Page className="reports">
      <NavBar backHref="/profile" />
      <PageHead title="Monthly report" subtitle="Spending recap & notes" />

      <nav id="reports-month" className="section report-month glass" aria-label="Report month">
        <IconBtn icon="solar:alt-arrow-left-linear" label="Previous month" plain onClick={() => void shiftMonth(-1)} />
        <div className="report-month-label" aria-live="polite">
          <strong>{monthLabel || " "}</strong>
          <span className={state?.live ? "is-live" : undefined}>{state?.label ?? " "}</span>
        </div>
        <IconBtn icon="solar:alt-arrow-right-linear" label="Next month" plain onClick={() => void shiftMonth(1)} />
      </nav>

      {isLoading ? (
        <div className="section skel-stack report-skeleton" aria-busy="true" aria-label="Loading">
          <span className="skel" style={{ height: 176, borderRadius: 24 }} />
          <span className="skel" style={{ height: 96, borderRadius: 20 }} />
          <span className="skel" style={{ height: 18, width: 140 }} />
          <span className="skel" style={{ height: 200, borderRadius: 20 }} />
        </div>
      ) : !hasBudget ? (
        <section className="section report-empty">
          <Empty
            icon="solar:document-text-bold"
            title="No budget this month"
            text="Reports summarise how you spent against your budget. Set up a budget this month to see yours."
            action={{ label: "Set up your budget", href: "/budget" }}
          />
        </section>
      ) : (
        <div className="report-body">
          <section className="section">
            <div className={`card card--hero paw-watermark report-hero${remaining < 0 ? " is-over" : ""}`} aria-label="Spent this month">
              <div className="report-hero-top">
                <span className="card-label">Spent</span>
                <span className={`chip ${remaining >= 0 ? "chip--positive" : "chip--danger"}`}>
                  {remaining >= 0 ? `${fmt(remaining)} left` : `${fmt(-remaining)} over`}
                </span>
              </div>
              <p className="figure">{fmt(totalSpent)}</p>
              <div
                className="meter meter--lg"
                role="meter"
                aria-label="Budget used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(Math.min(100, used))}
              >
                <span style={{ width: `${Math.min(100, used)}%` }} />
              </div>
              <p className="report-hero-note">
                {Math.round(used)}% of your {fmt(totalBudget)} budget
              </p>
            </div>

            <ul className="stat-tiles report-stats">
              <li className="stat-tile">
                <span className="row-icon tone-blue">
                  <Icon name="solar:wallet-bold" />
                </span>
                <span className="stat-label">Budget</span>
                <strong className="stat-value">{fmt(totalBudget)}</strong>
              </li>
              <li className="stat-tile">
                <span className="row-icon tone-indigo">
                  <Icon name="solar:pie-chart-2-bold" />
                </span>
                <span className="stat-label">Allocated</span>
                <strong className="stat-value">{fmt(summary!.totalAllocated)}</strong>
              </li>
            </ul>
          </section>

          <section className="section" aria-labelledby="report-category-head">
            <div className="section-head" id="reports-summary">
              <h2 className="section-title" id="report-category-head">
                By category · {categories.length}
              </h2>
              <span className="report-key" aria-hidden="true">
                <i className="report-key-planned" />
                Allocated
                <i className="report-key-spent" />
                Spent
              </span>
            </div>
            <div className="card report-split">
              <Donut categories={categories} totalSpent={totalSpent} label={fmt(totalSpent)} />
              <ul className="report-legend">
                {categories.map((c) => {
                  const paint = categoryPaint(c);
                  return (
                    <li key={c.id} className={paint.className} style={paint.style}>
                      <span className="legend-swatch" />
                      <span className="legend-name">{c.name}</span>
                      <span className="legend-share">
                        {totalSpent > 0 ? Math.round((c.spent / totalSpent) * 100) : 0}%
                      </span>
                      <span className="legend-amount">{fmt(c.spent)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <ul className="list report-categories">
              {categories.map((c) => {
                const pct = c.allocated > 0 ? (c.spent / c.allocated) * 100 : 0;
                const over = pct > 100;
                const difference = c.allocated - c.spent;
                const paint = categoryPaint(c);
                return (
                  <li key={c.id}>
                    <div className={`row report-category${over ? " is-over" : ""}${paint.className ? ` ${paint.className}` : ""}`} style={paint.style}>
                      <span className={`row-icon row-icon--tint${paint.className ? ` ${paint.className}` : ""}`} style={paint.style}>
                        <Icon name={categoryIcon(c.icon, c.name)} />
                      </span>
                      <div className="row-body">
                        <div className="report-line">
                          <strong className="row-title row-title--strong">{c.name}</strong>
                          <span className="row-amount">
                            {fmt(c.spent)}
                            <span className="of"> / {fmt(c.allocated)}</span>
                          </span>
                        </div>
                        <div className="report-bars">
                          <span className="report-bar report-bar--planned" role="img" aria-label={`Allocated ${fmt(c.allocated)}`}>
                            <span style={{ width: `${Math.min(100, (c.allocated / maxCatValue) * 100)}%` }} />
                          </span>
                          <span
                            className="report-bar report-bar--spent"
                            role="meter"
                            aria-label={`${c.name} spent`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(Math.min(100, pct))}
                          >
                            <span style={{ width: `${Math.min(100, pct)}%` }} />
                          </span>
                        </div>
                        <p className="row-subtitle report-note">
                          <b>{difference >= 0 ? `${fmt(difference)} left` : `${fmt(-difference)} over`}</b>
                          {` · ${Math.round(pct)}% of allocation used`}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {topMerchants.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title">Top spends</h2>
                <span className="report-count">
                  {summary!.txnCount} {summary!.txnCount === 1 ? "spend" : "spends"}
                </span>
              </div>
              <ol className="list report-top">
                {topMerchants.map((m, index) => (
                  <li key={m.label}>
                    <div className="row">
                      <span className="report-rank" aria-hidden="true">
                        {index + 1}
                      </span>
                      <div className="row-body">
                        <div className="report-line">
                          <strong className="row-title">{m.label}</strong>
                          <span className="row-amount">{fmt(m.amount)}</span>
                        </div>
                        <div className="meter" aria-hidden="true">
                          <span style={{ width: `${(m.amount / biggest) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}

      {!isLoading && (
        <section className="section" aria-labelledby="report-notes-head">
          <div className="section-head">
            <h2 className="section-title" id="report-notes-head">
              Notes
            </h2>
          </div>
          <div className="card report-notes">
            {canGenerate && (
              <button
                type="button"
                className="btn btn--tinted btn--sm report-generate"
                onClick={handleGenerate}
                disabled={generating}
                aria-busy={generating || undefined}
              >
                {generating ? <Icon name="solar:refresh-linear" /> : <Icon name="solar:magic-stick-3-bold" />}
                <span>{generating ? "Generating…" : "Generate AI summary"}</span>
              </button>
            )}
            {genError && (
              <p className="report-error" role="alert">
                Couldn&apos;t generate a summary. Try again.
              </p>
            )}
            <label className="visually-hidden" htmlFor="report-notes">
              Notes for this month
            </label>
            <textarea
              id="report-notes"
              ref={setNotesRef}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                autosize(e.target);
              }}
              placeholder="How did this month go? Anything to remember…"
              rows={4}
            />
            <div className="report-notes-footer">
              <span className="report-saved" aria-live="polite">
                {savedHint ? (
                  <>
                    <Icon name="solar:check-circle-bold" />
                    Saved
                  </>
                ) : null}
              </span>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={handleSave}
                disabled={!summary?.budgetId || saveNotes.isPending}
                aria-busy={saveNotes.isPending || undefined}
              >
                {saveNotes.isPending ? "Saving…" : "Save notes"}
              </button>
            </div>
          </div>
        </section>
      )}
    </Page>
  );
}
