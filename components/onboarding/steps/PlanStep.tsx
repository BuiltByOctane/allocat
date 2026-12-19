"use client";

import { useState, type CSSProperties } from "react";
import { Segmented } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { AnimatedNumber } from "../AnimatedNumber";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, formatWholeAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import { FIXED_CATEGORIES } from "@/lib/budget/fixedCategories";
import { SPLIT_PRESETS, STARTER_ITEMS, presetLabel, presetPct, splitTotal, type SplitPreset } from "@/lib/budget/starterPlan";
import type { CustomSplit, SplitCategory } from "@/lib/budget/planDraft";

export interface PlanStepProps {
  amount: number;
  /** Chosen start day (null computes as 1). */
  payday: number | null;
  preset: SplitPreset;
  /** Amounts typed in "Custom" mode; null = the preset's split. */
  custom: CustomSplit | null;
  onPreset: (id: SplitPreset["id"] | "custom") => void;
  onCustom: (category: SplitCategory, amount: number) => void;
  /** On to the per-category steps (Needs first). */
  onNext: () => void;
  onSkip: () => void;
  busy: "skip" | null;
}

// Other starts at 0, so the preview shows the three it fills.
const SHOWN = FIXED_CATEGORIES.filter((c) => c.name !== "Other") as (typeof FIXED_CATEGORIES)[number][];

/** Step 4: the split of the monthly amount across Needs / Wants / Savings,
 *  either by a preset (live as it changes) or "Custom", where the user types
 *  each category's amount. Next walks through each category's items; "Skip
 *  for now" leaves setup to the Budget tab. */
export function PlanStep({ amount, payday, preset, custom, onPreset, onCustom, onNext, onSkip, busy }: PlanStepProps) {
  const fmt = useFormatCurrency();
  const haptic = useHaptic();
  const { def } = useCurrency();
  const locale = def.locale;
  const [texts, setTexts] = useState<Partial<Record<SplitCategory, string>>>({});

  const suggested = splitTotal(amount, preset);
  const amounts: Record<SplitCategory, number> = custom ?? {
    Needs: suggested.Needs,
    Wants: suggested.Wants,
    Savings: suggested.Savings,
  };
  const presetShare = presetPct(preset);
  const share = (name: SplitCategory) =>
    custom ? (amount > 0 ? Math.round((amounts[name] / amount) * 100) : 0) : presetShare[name];

  const assigned = amounts.Needs + amounts.Wants + amounts.Savings;
  const left = amount - assigned;

  return (
    <>
      <h1 className="ob-q-title">Your plan</h1>
      <p className="ob-lead">
        {custom
          ? `Type what each part gets from ${fmt(amount)}. Next, you'll fine-tune each part.`
          : `Here's how ${fmt(amount)} splits across your month. Pick what fits, or set your own. Next, you'll fine-tune each part.`}
      </p>

      <div className="ob-split-head">
        <h2 className="section-caption">Needs / Wants / Savings</h2>
        <Segmented
          className="ob-presets"
          label="Split"
          options={[
            ...SPLIT_PRESETS.map((p) => ({ value: p.id as SplitPreset["id"] | "custom", label: presetLabel(p) })),
            { value: "custom" as const, label: "Custom" },
          ]}
          value={custom ? "custom" : preset.id}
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
            style={{ flexGrow: Math.max(custom ? 0 : 1, amounts[c.name as SplitCategory]), "--c": "var(--row-color)", "--i": i } as CSSProperties}
          />
        ))}
      </div>

      <ul className="list ob-cats">
        {SHOWN.map((c, i) => {
          const name = c.name as SplitCategory;
          return (
            <li key={c.name} style={{ "--i": i } as CSSProperties}>
              <div className="row">
                <span className={`row-icon tone-${c.tone}`} aria-hidden="true">
                  <Icon name={c.icon} />
                </span>
                <span className="row-body">
                  <span className="row-title row-title--strong">
                    {c.name} <span className="ob-cat-pct">{share(name)}%</span>
                  </span>
                  <span className="row-subtitle">{STARTER_ITEMS[c.name].join(" · ")}</span>
                </span>
                {custom ? (
                  <label className="ob-split-field">
                    <span className="ob-split-symbol" aria-hidden="true">
                      {def.symbol}
                    </span>
                    <input
                      className="ob-split-input"
                      inputMode="numeric"
                      enterKeyHint="done"
                      autoComplete="off"
                      placeholder={amountToInput(suggested[name], locale) || "0"}
                      aria-label={`${c.name} amount in ${def.code}`}
                      value={texts[name] ?? amountToInput(custom[name], locale)}
                      onChange={(e) => {
                        const text = formatWholeAmountInput(e.target.value, locale);
                        setTexts((t) => ({ ...t, [name]: text }));
                        onCustom(name, parseAmountInput(text, locale));
                      }}
                      onBlur={() => setTexts((t) => ({ ...t, [name]: undefined }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                  </label>
                ) : (
                  <span className="row-amount">
                    <AnimatedNumber value={amounts[name]} duration={0.5} format={(v) => fmt(Math.round(v))} />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {custom ? (
        <p className={`ob-left ob-split-left${left < 0 ? " is-over" : left === 0 ? " is-zero" : ""}`} role="status">
          <span>{left < 0 ? "Over your monthly amount by" : "Not assigned yet:"}</span>
          <b>{fmt(Math.abs(left))}</b>
        </p>
      ) : null}
      {custom && left < 0 ? (
        <p className="ob-left-hint">Your monthly budget becomes {fmt(assigned)}.</p>
      ) : null}

      <div className="ob-actions btn-stack">
        <button
          className="btn btn--primary"
          type="button"
          onClick={onNext}
          disabled={busy !== null || payday === null || (custom !== null && assigned === 0)}
        >
          Next: Needs
        </button>
        <button className="btn btn--plain" type="button" onClick={onSkip} disabled={busy !== null} aria-busy={busy === "skip"}>
          <span className="spinner" aria-hidden="true" />
          <span className="btn-hide-busy">Skip for now</span>
        </button>
      </div>
    </>
  );
}
