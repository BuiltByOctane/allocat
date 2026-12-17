"use client";

import { Icon } from "@/components/ui/Icon";
import { Drawer } from "vaul";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CurrencyText } from "@/components/ui/CurrencyText";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useHaptic } from "@/lib/hooks/useHaptic";
import {
  useBudgetTemplates,
  useEnsureBudgetRow,
  useSetupBudget,
  TEMPLATES_KEY,
} from "@/lib/hooks/useBudget";
import {
  templateToSetupCategories,
  resolveEffectiveTotal,
  rebalanceAllocations,
  type SetupCategory,
} from "@/lib/budget/setupMath";
import { PREDEFINED_TEMPLATES, type BudgetTemplate } from "@/lib/budget-templates";
import {
  deleteBudgetTemplate,
  type SaveTemplateInput,
} from "@/lib/actions/budget-templates";
import { clearDraftPlan, type QuizDraft } from "@/lib/budget/quizDraft";

interface BudgetQuickSetupProps {
  isOpen: boolean;
  onClose: () => void;
  /** Resolved budget row id, or "" when the month has no row yet. */
  budgetId: string;
  month: number;
  year: number;
  onDone: () => void;
  /** Open the full template editor for a custom template (BudgetSetupSheet). */
  onEditTemplate?: (t: BudgetTemplate) => void;
  /** A plan built by the onboarding quiz but not saved ("Not now — keep it
   *  for later"). When present, quick-setup opens pre-filled at step 2
   *  instead of the blank step-1 question. */
  initialDraft?: QuizDraft | null;
}

const FIFTY_THIRTY_TWENTY = PREDEFINED_TEMPLATES.find((t) => t.id === "50-30-20")!;

/** Anchor amounts for the step-1 chips — currency-agnostic round numbers. */
const AMOUNT_ANCHORS = [30000, 50000, 75000];

/** Plain-language one-liners for the silent 50/30/20 default, matching the UX
 *  audit's mocks. Other templates fall back to a plain "% of budget" caption. */
const SPLIT_DESCRIPTIONS: Record<string, string> = {
  Needs: "Rent, groceries, bills",
  Wants: "Eating out, fun, shopping",
  Savings: "Future you",
};

/**
 * Two-step budget creation: (1) one question — how much this month — with
 * amount-anchor chips; (2) a split that's already done — 50/30/20 pre-filled
 * with real rupee amounts and a drag-to-rebalance slider per category, so the
 * sum always equals the total. Everything else (other methods, custom
 * categories, save-as-template) sits behind "More ways to split". Item
 * editing still happens later on each category's detail page.
 */
export function BudgetQuickSetup({
  isOpen,
  onClose,
  budgetId,
  month,
  year,
  onDone,
  onEditTemplate,
  initialDraft,
}: BudgetQuickSetupProps) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const qc = useQueryClient();
  const ensureRow = useEnsureBudgetRow();
  const setupMutation = useSetupBudget();
  const templatesQuery = useBudgetTemplates();

  const [step, setStep] = useState<1 | 2>(1);
  const [totalBudget, setTotalBudget] = useState("");
  const [pickedTemplate, setPickedTemplate] = useState<BudgetTemplate | null>(null);
  const [categories, setCategories] = useState<SetupCategory[]>([]);
  const [newCatName, setNewCatName] = useState("");
  const [newCatAmount, setNewCatAmount] = useState("");
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [showMoreWays, setShowMoreWays] = useState(false);
  const [fromDraft, setFromDraft] = useState(false);
  const [draftPlanName, setDraftPlanName] = useState("");

  const totalRef = useRef<HTMLInputElement>(null);

  const monthLabel = new Date(year, month - 1, 1).toLocaleString(undefined, {
    month: "long",
  });

  function startFresh() {
    haptic.light();
    setFromDraft(false);
    setStep(1);
    setTotalBudget("");
    setPickedTemplate(null);
    setCategories([]);
    setError("");
  }

  useEffect(() => {
    if (!isOpen) return;
    setNewCatName("");
    setNewCatAmount("");
    setSaveAsTemplate(false);
    setTemplateName("");
    setError("");
    setShowMoreWays(false);

    if (initialDraft) {
      setFromDraft(true);
      setDraftPlanName(initialDraft.planName);
      setStep(2);
      setTotalBudget(String(initialDraft.total));
      setPickedTemplate(null);
      setCategories(
        initialDraft.categories.map((c) => ({
          id: crypto.randomUUID(),
          name: c.name,
          icon: c.icon,
          allocation: c.allocation,
          allocationPct: null,
          items: c.items.map((i) => ({
            id: crypto.randomUUID(),
            name: i.name,
            allocation: i.allocation,
            linkType: null,
            linkId: null,
            templateItemId: null,
          })),
        }))
      );
      return;
    }

    setFromDraft(false);
    setStep(1);
    setTotalBudget("");
    setPickedTemplate(null);
    setCategories([]);
    const t = setTimeout(() => totalRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [isOpen, initialDraft]);

  const totalNum = parseFloat(totalBudget) || 0;
  const totalAllocated = categories.reduce((s, c) => s + c.allocation, 0);
  const leftToAllocate = totalNum - totalAllocated;
  const isOverAllocated = totalNum > 0 && leftToAllocate < 0;
  const effective = resolveEffectiveTotal(totalNum, totalAllocated);
  const canCreate = effective.total > 0 || categories.length > 0;

  /** Apply a template against the current total. Categories with no pct (e.g.
   *  Zero-Based, Bare Minimum) would otherwise land on a wall of ₹0s — split
   *  the total evenly across them instead. */
  function applyTemplate(t: BudgetTemplate, total: number) {
    haptic.selection();
    if (t.id === "blank") {
      setPickedTemplate(null);
      setCategories([]);
      setError("");
      return;
    }
    let next = templateToSetupCategories(t, total, () => crypto.randomUUID());
    const allocatedSum = next.reduce((s, c) => s + c.allocation, 0);
    if (allocatedSum === 0 && next.length > 0 && total > 0) {
      const base = Math.floor(total / next.length);
      const remainder = total - base * next.length;
      next = next.map((c, i) => ({
        ...c,
        allocationPct: null,
        allocation: base + (i < remainder ? 1 : 0),
      }));
    }
    setPickedTemplate(t);
    setCategories(next);
    setError("");
  }

  function handleContinue() {
    if (totalNum <= 0) {
      setError("Enter your monthly amount to continue.");
      haptic.error();
      return;
    }
    setError("");
    applyTemplate(FIFTY_THIRTY_TWENTY, totalNum);
    setStep(2);
  }

  function handleSliderChange(id: string, val: number) {
    setCategories((prev) => rebalanceAllocations(prev, id, val, totalNum));
  }

  function updateAllocation(id: string, val: string) {
    const num = parseFloat(val) || 0;
    setCategories((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, allocation: num, allocationPct: null } : c
      )
    );
  }

  function updateName(id: string, name: string) {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
  }

  function removeCategory(id: string) {
    haptic.heavy();
    setCategories((prev) => prev.filter((c) => c.id !== id));
  }

  function addCategory() {
    const name = newCatName.trim();
    if (!name) return;
    haptic.selection();
    // Capture the amount here too: it becomes the category allocation, and the
    // generic starter item ("Item 1") seeded on first open of the detail page
    // gets this whole amount. No item seeding here — setup stays category-level.
    const amount = Math.max(0, parseFloat(newCatAmount) || 0);
    setCategories((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name,
        icon: null,
        allocation: amount,
        allocationPct: null,
        items: [],
      },
    ]);
    setNewCatName("");
    setNewCatAmount("");
  }

  async function handleDeleteTemplate(id: string) {
    haptic.heavy();
    try {
      await deleteBudgetTemplate(id);
      qc.invalidateQueries({ queryKey: TEMPLATES_KEY });
    } catch {
      /* list refetch reconciles */
    }
  }

  function buildTemplatePayload(finalTotal: number): SaveTemplateInput {
    return {
      name: templateName.trim(),
      description: pickedTemplate?.description?.trim() || "Custom template",
      preview: categories.map((c) => c.name).slice(0, 4),
      categories: categories.map((c) => ({
        name: c.name,
        icon: c.icon,
        allocationPct:
          finalTotal > 0 && c.allocation > 0
            ? Math.round((c.allocation / finalTotal) * 100)
            : null,
        items: c.items.map((i) => ({
          name: i.name,
          templateItemId: i.templateItemId ?? i.id,
          plannedAmount: i.allocation > 0 ? i.allocation : undefined,
          linkType: i.linkType ?? undefined,
          linkId: i.linkId ?? undefined,
        })),
      })),
    };
  }

  async function handleCreate() {
    if (!canCreate || isCreating) return;
    const willSaveTemplate = saveAsTemplate && categories.length > 0;
    if (willSaveTemplate && !templateName.trim()) {
      setError("Give the template a name.");
      haptic.error();
      return;
    }

    setIsCreating(true);
    setError("");
    try {
      const resolvedBudgetId = budgetId || (await ensureRow(month, year));

      const savedTemplateId = willSaveTemplate ? crypto.randomUUID() : null;
      const templateId = savedTemplateId ?? pickedTemplate?.id ?? null;

      await setupMutation.mutateAsync({
        budgetId: resolvedBudgetId,
        month,
        year,
        totalBudget: effective.total,
        templateId,
        categories: categories.filter((c) => c.name.trim()),
        saveAsTemplate: willSaveTemplate
          ? {
              id: savedTemplateId!,
              payload: buildTemplatePayload(effective.total),
            }
          : null,
      });

      haptic.success();
      clearDraftPlan();
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the budget.");
      haptic.error();
    } finally {
      setIsCreating(false);
    }
  }

  const userTemplates = templatesQuery.data ?? [];
  const sliderStep = Math.max(1, Math.round(totalNum / 200));

  return (
    <Drawer.Root repositionInputs={false}
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content
          aria-describedby="quick-setup-description"
          className="sheet budget-setup-sheet"
        >
          <div className="sheet-handle" aria-hidden />

          {step === 1 ? (
            <div className="setup-step">
              <div className="setup-head">
                <div className="setup-head-text">
                  <Drawer.Title className="sheet-title">
                    How much can you spend in {monthLabel}?
                  </Drawer.Title>
                  <p id="quick-setup-description" className="sheet-text">
                    Just one number - we&apos;ll split it for you.
                  </p>
                </div>
              </div>

              <div className="setup-body">
                <label className="field-amount setup-total">
                  <span className="visually-hidden">Total budget</span>
                  <CurrencySymbol className="field-amount-symbol" />
                  <input
                    ref={totalRef}
                    type="number"
                    inputMode="decimal"
                    value={totalBudget}
                    onChange={(e) => {
                      setTotalBudget(e.target.value);
                      setError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleContinue();
                    }}
                    placeholder="e.g. 50000"
                    min="0"
                    className="field-input"
                  />
                </label>

                <div className="chip-wrap">
                  {AMOUNT_ANCHORS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        haptic.selection();
                        setTotalBudget(String(amt));
                        setError("");
                      }}
                      aria-pressed={totalNum === amt}
                      className="chip-filter"
                    >
                      {fmt(amt)}
                    </button>
                  ))}
                </div>

                <p className="sheet-error" role="alert">
                  {error}
                </p>
              </div>

              <div className="setup-foot">
                <button
                  type="button"
                  onClick={handleContinue}
                  disabled={totalNum <= 0}
                  className="btn btn--primary"
                >
                  Continue
                </button>
              </div>
            </div>
          ) : (
            <div className="setup-step">
              <div className="setup-head">
                <button
                  type="button"
                  onClick={() => {
                    haptic.light();
                    setStep(1);
                  }}
                  className="icon-btn icon-btn--sm icon-btn--plain"
                  aria-label="Back"
                >
                  <Icon name="solar:alt-arrow-left-linear" />
                </button>
                <div className="setup-head-text">
                  <Drawer.Title className="sheet-title">Here&apos;s your split</Drawer.Title>
                  <p id="quick-setup-description" className="sheet-text">
                    Rename, add, or drag any category. Sliders keep it adding up.
                  </p>
                </div>
              </div>

              <div className="setup-body">
                {fromDraft && (
                  <p className="callout setup-note">
                    <Icon name="solar:magic-stick-3-bold" />
                    <span>From your quiz: {draftPlanName}</span>
                    <button type="button" onClick={startFresh} className="btn btn--plain btn--sm">
                      Start fresh
                    </button>
                  </p>
                )}
                {/* One unified list — every category has an editable name, an
                    editable amount, a drag-to-rebalance slider, and a remove
                    button, whether it came from a template or was added by hand.
                    Drag = rebalance (sum stays on total); typing an amount is
                    free (the progress bar + total-bump absorb any mismatch). */}
                <div className="setup-cats">
                  {categories.map((cat) => {
                    const pct =
                      totalNum > 0 ? Math.round((cat.allocation / totalNum) * 100) : 0;
                    const description = SPLIT_DESCRIPTIONS[cat.name] ?? null;
                    return (
                      <div key={cat.id} className="setup-cat">
                        <div className="setup-cat-row">
                          <span className="setup-cat-icon" aria-hidden>
                            {cat.icon || "📁"}
                          </span>
                          <input
                            type="text"
                            value={cat.name}
                            onChange={(e) => updateName(cat.id, e.target.value)}
                            placeholder="Category"
                            aria-label="Category name"
                            className="setup-input setup-input--strong"
                          />
                          <span className="setup-amount">
                            <CurrencySymbol />
                            <input
                              type="number"
                              inputMode="decimal"
                              value={cat.allocation || ""}
                              onChange={(e) => updateAllocation(cat.id, e.target.value)}
                              placeholder="0"
                              min="0"
                              aria-label={`${cat.name} amount`}
                              className="setup-input"
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => removeCategory(cat.id)}
                            className="icon-btn icon-btn--sm icon-btn--plain"
                            aria-label={`Remove ${cat.name}`}
                          >
                            <Icon name="solar:close-linear" />
                          </button>
                        </div>
                        <p className="setup-cat-meta">
                          {description ? `${description} · ${pct}%` : `${pct}% of budget`}
                        </p>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(totalNum, 1)}
                          step={sliderStep}
                          value={Math.min(cat.allocation, Math.max(totalNum, 1))}
                          onChange={(e) =>
                            handleSliderChange(cat.id, Number(e.target.value))
                          }
                          disabled={totalNum <= 0}
                          className="setup-range"
                          aria-label={`${cat.name} slider`}
                        />
                      </div>
                    );
                  })}

                  <div className="setup-cat setup-cat--add">
                    <div className="setup-cat-row">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addCategory();
                        }}
                        placeholder="Add category…"
                        aria-label="New category name"
                        className="setup-input"
                      />
                      <span className="setup-amount">
                        <CurrencySymbol />
                        <input
                          type="number"
                          inputMode="decimal"
                          value={newCatAmount}
                          onChange={(e) => setNewCatAmount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") addCategory();
                          }}
                          placeholder="0"
                          min="0"
                          aria-label="New category amount"
                          className="setup-input"
                        />
                      </span>
                      <button
                        type="button"
                        onClick={addCategory}
                        disabled={!newCatName.trim()}
                        className="icon-btn icon-btn--sm icon-btn--plain"
                        aria-label="Add category"
                      >
                        <Icon name="solar:add-circle-linear" />
                      </button>
                    </div>
                  </div>
                </div>

                {(totalNum > 0 || totalAllocated > 0) && (
                  <div className={`setup-progress ${isOverAllocated ? "is-over" : ""}`}>
                    <div className="meter">
                      <span
                        style={{
                          width: `${
                            totalNum > 0
                              ? Math.min(100, Math.round((totalAllocated / totalNum) * 100))
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <div className="setup-progress-meta">
                      <span>
                        <CurrencyText value={totalAllocated} /> allocated
                      </span>
                      <span className={`setup-progress-state ${isOverAllocated ? "is-over" : ""}`}>
                        {isOverAllocated ? (
                          <>
                            <CurrencyText value={Math.abs(leftToAllocate)} /> over - total will adjust
                          </>
                        ) : leftToAllocate === 0 ? (
                          "All assigned"
                        ) : (
                          <>
                            <CurrencyText value={leftToAllocate} /> left
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                )}

                {/* More ways to split — other methods, custom categories, save-as-template */}
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      haptic.light();
                      setShowMoreWays((v) => !v);
                    }}
                    aria-expanded={showMoreWays}
                    className="btn btn--plain btn--sm setup-more"
                  >
                    More ways to split
                    <Icon name="solar:alt-arrow-down-linear" className={showMoreWays ? "is-open" : undefined} />
                  </button>

                  {showMoreWays && (
                    <>
                      <h3 className="section-caption">Start from</h3>
                      <div className="chip-wrap">
                        {PREDEFINED_TEMPLATES.map((t) => {
                          const active =
                            t.id === "blank"
                              ? pickedTemplate === null && categories.length === 0
                              : pickedTemplate?.id === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => applyTemplate(t, totalNum)}
                              aria-pressed={active}
                              className="chip-filter"
                            >
                              {t.name}
                            </button>
                          );
                        })}
                      </div>

                      {userTemplates.length > 0 && (
                        <>
                          <h3 className="section-caption">My templates</h3>
                          <ul className="list list--flush">
                            {userTemplates.map((t) => (
                              <li key={t.id}>
                                <div className="row setup-tpl-row">
                                  <button
                                    type="button"
                                    onClick={() => applyTemplate(t, totalNum)}
                                    className="setup-tpl-pick"
                                  >
                                    <span className="row-title">{t.name}</span>
                                    {t.preview.length > 0 && (
                                      <span className="row-subtitle">{t.preview.slice(0, 4).join(" · ")}</span>
                                    )}
                                  </button>
                                  {pickedTemplate?.id === t.id && (
                                    <Icon name="solar:check-read-linear" className="setup-tpl-check" />
                                  )}
                                  {onEditTemplate && (
                                    <button
                                      type="button"
                                      onClick={() => onEditTemplate(t)}
                                      className="icon-btn icon-btn--sm icon-btn--plain"
                                      aria-label={`Edit template ${t.name}`}
                                    >
                                      <Icon name="solar:pen-linear" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTemplate(t.id)}
                                    className="icon-btn icon-btn--sm icon-btn--plain"
                                    aria-label={`Delete template ${t.name}`}
                                  >
                                    <Icon name="solar:trash-bin-trash-linear" />
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}

                      {categories.length > 0 && (
                        <label className="setup-toggle">
                          <input
                            type="checkbox"
                            role="switch"
                            className="switch"
                            checked={saveAsTemplate}
                            onChange={() => setSaveAsTemplate((v) => !v)}
                            aria-label="Save as template"
                          />
                          {saveAsTemplate ? (
                            <input
                              type="text"
                              value={templateName}
                              onChange={(e) => setTemplateName(e.target.value)}
                              placeholder="Template name"
                              aria-label="Template name"
                              className="setup-input"
                            />
                          ) : (
                            <span>Save as template for next time</span>
                          )}
                        </label>
                      )}
                    </>
                  )}
                </div>

                <p className="sheet-error" role="alert">
                  {error}
                </p>
              </div>

              <div className="setup-foot">
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={!canCreate || isCreating}
                  aria-busy={isCreating || undefined}
                  className="btn btn--primary"
                >
                  {isCreating
                    ? "Creating…"
                    : effective.bumped
                      ? `Create - set total to ${fmt(effective.total)}`
                      : "Create my budget"}
                </button>
              </div>
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
