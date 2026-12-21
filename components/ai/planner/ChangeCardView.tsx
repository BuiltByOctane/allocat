"use client";

import { Icon } from "@/components/ui/Icon";
import type { CardState, Change, ChangeCard } from "@/lib/ai/planner/changes";
import { canUndo } from "./cardState";

export function lineOf(c: Change, fmt: (n: number) => string): { title: string; value: string } {
  const what = c.display ?? "";
  switch (c.type) {
    case "set_budget_total":
      return { title: "Budget total", value: c.before !== undefined ? `${fmt(c.before)} → ${fmt(c.amount)}` : fmt(c.amount) };
    case "set_category_total":
      return { title: `${what} total`, value: c.before !== undefined ? `${fmt(c.before)} → ${fmt(c.amount)}` : fmt(c.amount) };
    case "add_item":
      return { title: `Add ${c.name} (${what})`, value: fmt(c.planned) };
    case "update_item":
      return {
        title: c.name && c.name !== c.before?.name ? `${c.before?.name ?? what} → ${c.name}` : what,
        value: c.planned !== undefined ? `${c.before ? `${fmt(c.before.planned)} → ` : ""}${fmt(c.planned)}` : "",
      };
    case "delete_item":
      return { title: `Remove ${what}`, value: c.before ? fmt(c.before.planned) : "" };
    case "move_money":
      return { title: `Move ${what}`, value: fmt(c.amount) };
    case "log_spend":
      return { title: `Spend on ${what} · ${c.label}`, value: fmt(c.amount) };
    case "add_goal":
      return { title: `New goal ${c.name}`, value: fmt(c.target) };
    case "update_goal":
      return {
        title: c.name && c.name !== c.before?.name ? `${what} → ${c.name}` : `${what} goal`,
        value: c.target !== undefined ? `${c.before ? `${fmt(c.before.target)} → ` : ""}${fmt(c.target)}` : "",
      };
    case "plan_cycle":
      return {
        title: `Plan for ${what.toLowerCase()}: ${c.categories.length} categories, ${c.categories.reduce((s, x) => s + x.items.length, 0)} items`,
        value: fmt(c.total),
      };
  }
}

/** A Planner change card: before → after per change, Review (edit, then Apply), then Applied with Undo. */
export function ChangeCardView({
  card,
  state,
  fmt,
  edited,
  onReview,
  onUndo,
}: {
  card: ChangeCard;
  state: CardState;
  fmt(n: number): string;
  /** The user changed the proposal before applying it. */
  edited?: boolean;
  onReview(): void;
  onUndo(): void;
}) {
  const skipped = state.status === "applied" ? state.skipped : [];
  const busy = state.status === "applying" || state.status === "undoing";
  const done = state.status === "applied" || state.status === "partial";
  const undoable = done && canUndo(state.applied);

  return (
    <div className="card change-card">
      <p className="change-card-title">{card.title}</p>
      <ul className="change-card-lines">
        {card.changes.map((c, i) => {
          const line = lineOf(c, fmt);
          const skip = skipped.find((s) => s.change === c || JSON.stringify(s.change) === JSON.stringify(c));
          return (
            <li key={i} className={skip ? "is-skipped" : undefined}>
              <span className="change-card-what">
                {line.title}
                {skip && skip.status === "skip" ? <span className="change-card-reason">{skip.reason}, skipped</span> : null}
              </span>
              <span className="change-card-value">{line.value}</span>
            </li>
          );
        })}
      </ul>
      <div className="change-card-actions">
        {state.status === "undone" ? (
          <span className="change-card-note">Undone</span>
        ) : done ? (
          <>
            <span className="change-card-note is-done">
              <Icon name="solar:check-circle-bold" />
              {state.status === "partial" ? "Partly applied" : edited ? "Applied with your edits" : "Applied"}
            </span>
            {undoable ? (
              <button type="button" className="btn btn--sm btn--gray" disabled={busy} onClick={onUndo}>
                <Icon name="solar:undo-left-linear" />
                Undo
              </button>
            ) : null}
          </>
        ) : busy ? (
          <span className="change-card-note">Applying…</span>
        ) : (
          <button type="button" className="btn btn--sm btn--tinted" onClick={onReview}>
            Review and apply
          </button>
        )}
      </div>
      {state.status === "partial" ? (
        <p className="change-card-reason" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
