"use client";

import { useMemo, type CSSProperties } from "react";
import { Segmented } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { AnimatedNumber } from "../AnimatedNumber";
import { BudgetGaugeCard, daysLeftText } from "@/components/dashboard/BudgetGaugeCard";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { FIXED_CATEGORIES } from "@/lib/budget/fixedCategories";
import { SPLIT_PRESETS, STARTER_ITEMS, presetLabel, presetPct, splitTotal, type SplitPreset } from "@/lib/budget/starterPlan";
import { computeRange, daysLeft, labelForDate, toISODate } from "@/lib/budget/period";
import { shortDate } from "@/lib/budget/cycleText";

export interface PlanStepProps {
  amount: number;
  /** Chosen start day (null computes as 1). */
  payday: number | null;
  preset: SplitPreset;
  onPreset: (id: SplitPreset["id"]) => void;
  onStart: () => void;
  onSkip: () => void;
  busy: "save" | "skip" | null;
}

// Other starts at 0, so the preview shows the three it fills.
const SHOWN = FIXED_CATEGORIES.filter((c) => c.name !== "Other");

/** Step 4: Home's budget card as it will look today, and the split across
 *  Needs / Wants / Savings, live as the preset changes. */
export function PlanStep({ amount, payday, preset, onPreset, onStart, onSkip, busy }: PlanStepProps) {
  const fmt = useFormatCurrency();
  const haptic = useHaptic();

  const cycle = useMemo(() => {
    const today = toISODate(new Date());
    const day = payday ?? 1;
    const range = computeRange(labelForDate(today, day), day);
    return { range: `${shortDate(range.start)} – ${shortDate(range.end)}`, left: daysLeft(range, today) };
  }, [payday]);

  const amounts = splitTotal(amount, preset);
  const pct = presetPct(preset);

  return (
    <>
      <h1 className="ob-q-title">Your plan</h1>
      <p className="ob-lead">This is your Home screen today. Pick a split — you can fine-tune it later.</p>

      <BudgetGaugeCard
        className="ob-gauge"
        ariaLabel="Your budget this cycle"
        total={amount}
        spent={0}
        remaining={amount}
        tone="good"
        range={cycle.range}
        daysLeft={daysLeftText(cycle.left)}
      />

      <div className="ob-split-head">
        <h2 className="section-caption">Needs / Wants / Savings</h2>
        <Segmented
          className="ob-presets"
          label="Split"
          options={SPLIT_PRESETS.map((p) => ({ value: p.id, label: presetLabel(p) }))}
          value={preset.id}
          onChange={(id) => {
            haptic.selection();
            onPreset(id);
          }}
        />
      </div>

      <div className="ob-split" aria-hidden="true">
        {SHOWN.map((c, i) => (
          <span
            key={c.name}
            className={`tone-${c.tone}`}
            style={{ flexGrow: pct[c.name], "--c": "var(--row-color)", "--i": i } as CSSProperties}
          />
        ))}
      </div>

      <ul className="list ob-cats">
        {SHOWN.map((c, i) => (
          <li key={c.name} style={{ "--i": i } as CSSProperties}>
            <div className="row">
              <span className={`row-icon tone-${c.tone}`} aria-hidden="true">
                <Icon name={c.icon} />
              </span>
              <span className="row-body">
                <span className="row-title row-title--strong">
                  {c.name} <span className="ob-cat-pct">{pct[c.name]}%</span>
                </span>
                <span className="row-subtitle">{STARTER_ITEMS[c.name].join(" · ")}</span>
              </span>
              <span className="row-amount">
                <AnimatedNumber value={amounts[c.name]} duration={0.5} format={(v) => fmt(Math.round(v))} />
              </span>
            </div>
          </li>
        ))}
      </ul>

      <div className="ob-actions btn-stack">
        <button
          className="btn btn--primary"
          type="button"
          onClick={onStart}
          disabled={busy !== null || payday === null}
          aria-busy={busy === "save"}
        >
          <span className="spinner" aria-hidden="true" />
          <span>{busy === "save" ? "Setting up…" : "Start budgeting"}</span>
        </button>
        <button className="btn btn--plain" type="button" onClick={onSkip} disabled={busy !== null} aria-busy={busy === "skip"}>
          <span className="spinner" aria-hidden="true" />
          <span className="btn-hide-busy">Skip for now</span>
        </button>
      </div>
    </>
  );
}
