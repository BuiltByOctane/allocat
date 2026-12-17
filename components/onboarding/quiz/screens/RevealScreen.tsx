"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { AnimatedNumber } from "../../AnimatedNumber";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { Icon } from "@/components/ui/Icon";
import { buildPlanFromAnswers, type QuizPlan } from "@/lib/budget/quizMapping";
import type { QuizAnswersState } from "../useQuizAnswers";

export interface RevealScreenProps {
  answers: QuizAnswersState;
  onSave: (plan: QuizPlan) => Promise<void>;
  onDiscard: (plan: QuizPlan) => Promise<void>;
}

/** Category colours in plan order: Must-pays, Fun money, the goal. */
const SPLIT_COLORS = ["var(--brand)", "var(--gold)", "var(--positive)"];

/** Final quiz screen: shows the named, fully-allocated plan and lets the
 *  user save it or keep it for later. The plan is computed once on mount
 *  (empty dep array) - answers are already frozen by the time this, the
 *  quiz's last slide, mounts. */
export function RevealScreen({ answers, onSave, onDiscard }: RevealScreenProps) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const [busy, setBusy] = useState<"save" | "discard" | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => buildPlanFromAnswers(answers, () => crypto.randomUUID()), []);

  async function handleSave() {
    if (busy) return;
    haptic.success();
    setBusy("save");
    await onSave(plan);
  }

  async function handleDiscard() {
    if (busy) return;
    haptic.light();
    setBusy("discard");
    await onDiscard(plan);
  }

  const colorAt = (i: number) => SPLIT_COLORS[i] ?? "var(--brand)";

  return (
    <>
      <div className="ob-reveal-head">
        <span className="chip chip--positive">
          <Icon name="solar:check-circle-bold" />
          Your budget is ready
        </span>
        <h1 className="ob-q-title">{plan.planName}</h1>
        <p className="page-subtitle">Made from your answers · {fmt(plan.total)}</p>
      </div>

      <div className="ob-split" aria-hidden="true">
        {plan.categories.map((cat, i) => (
          <span
            key={cat.id}
            style={
              {
                flex: Math.max(cat.allocationPct ?? 0, 0),
                "--c": colorAt(i),
                "--i": i,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <ul className="list ob-cats">
        {plan.categories.map((cat, i) => (
          <li key={cat.id} style={{ "--i": i } as CSSProperties}>
            <div className="row">
              <span
                className="row-icon row-icon--tint"
                style={{ "--row-color": colorAt(i) } as CSSProperties}
                aria-hidden="true"
              >
                {cat.icon}
              </span>
              <span className="row-body">
                <span className="row-title row-title--strong">
                  {cat.name}{" "}
                  {cat.allocationPct !== null ? <span className="ob-cat-pct">{cat.allocationPct}%</span> : null}
                </span>
                <span className="row-subtitle">{cat.items.map((item) => item.name).join(" · ")}</span>
              </span>
              <span className="row-amount">
                <AnimatedNumber value={cat.allocation} format={(v) => fmt(Math.round(v))} />
              </span>
            </div>
          </li>
        ))}
      </ul>

      <p className="ob-reassure">Nothing&apos;s locked — you can change any of this after.</p>

      <div className="ob-actions btn-stack">
        <button
          className="btn btn--primary"
          type="button"
          onClick={handleSave}
          disabled={busy !== null}
          aria-busy={busy === "save"}
        >
          <span className="spinner" aria-hidden="true" />
          <span>{busy === "save" ? "Saving…" : "Save my budget"}</span>
        </button>
        <button
          className="btn btn--plain"
          type="button"
          onClick={handleDiscard}
          disabled={busy !== null}
          aria-busy={busy === "discard"}
        >
          <span className="spinner" aria-hidden="true" />
          <span className="btn-hide-busy">Not now — keep it for later</span>
        </button>
      </div>
    </>
  );
}
