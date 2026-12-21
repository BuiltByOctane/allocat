/**
 * AI Planner cards on the phone: a re-check against current data before
 * Apply (the card may be old), the card's state machine (Apply only from
 * ready, Undo only after Apply, so a double tap writes once), and the steps
 * that undo what was applied.
 */
import type { AppliedChange, CardState, Change, CheckResult, OwnedData } from "@/lib/ai/planner/changes";

/** Current IDB data in the same shape the server reads. */
export type IdbSnapshot = OwnedData;

const GONE = "no longer exists";
const CHANGED = "changed since this card was made";

const close = (a: number, b: number) => Math.abs(a - b) < 0.005;

function sideNow(side: { categoryId?: string; itemId?: string }, idb: IdbSnapshot): number | null {
  if (side.itemId) return idb.items[side.itemId]?.planned ?? null;
  if (side.categoryId) return idb.categories[side.categoryId]?.total ?? null;
  return null;
}

function check(c: Change, idb: IdbSnapshot): string | null {
  switch (c.type) {
    case "set_budget_total": {
      const b = idb.budgets[c.budgetId];
      if (!b) return `This budget ${GONE}`;
      return c.before !== undefined && !close(b.total, c.before) ? `The budget total ${CHANGED}` : null;
    }
    case "set_category_total": {
      const cat = idb.categories[c.categoryId];
      if (!cat) return `This category ${GONE}`;
      return c.before !== undefined && !close(cat.total, c.before) ? `${cat.name} ${CHANGED}` : null;
    }
    case "add_item":
      return !idb.budgets[c.budgetId] || !idb.categories[c.categoryId] ? `The category for ${c.name} ${GONE}` : null;
    case "update_item":
    case "delete_item": {
      const it = idb.items[c.itemId];
      if (!it) return `${c.before?.name ?? "This item"} ${GONE}`;
      if (c.before && (!close(it.planned, c.before.planned) || it.name !== c.before.name)) return `${it.name} ${CHANGED}`;
      return null;
    }
    case "move_money": {
      const from = sideNow(c.from, idb);
      const to = sideNow(c.to, idb);
      if (from === null || to === null) return `Something in this move ${GONE}`;
      if (c.before && (!close(from, c.before.from) || !close(to, c.before.to))) return `These amounts ${CHANGED}`;
      return null;
    }
    case "log_spend":
      return idb.items[c.itemId] ? null : `The item for this spend ${GONE}`;
    case "add_goal":
      return null;
    case "update_goal": {
      const g = idb.goals[c.goalId];
      if (!g) return `${c.before?.name ?? "This goal"} ${GONE}`;
      if (c.before && (!close(g.target, c.before.target) || g.name !== c.before.name)) return `${g.name} ${CHANGED}`;
      return null;
    }
    case "plan_cycle": {
      const id = idb.cycleOffsets[c.offset];
      return id && !idb.budgets[id]?.empty ? "That month already has a plan" : null;
    }
  }
}

export function checkChanges(changes: Change[], idb: IdbSnapshot): CheckResult[] {
  return changes.map((change) => {
    const reason = check(change, idb);
    return reason ? { change, status: "skip", reason } : { change, status: "ok" };
  });
}

export type CardAction =
  | { type: "apply" }
  | { type: "applied"; applied: AppliedChange[]; skipped: CheckResult[] }
  | { type: "failed"; applied: AppliedChange[]; error: string }
  | { type: "undo" }
  | { type: "undone" }
  | { type: "undo_failed"; back: CardState };

export function cardReducer(s: CardState, a: CardAction): CardState {
  switch (a.type) {
    case "apply":
      return s.status === "ready" ? { status: "applying" } : s;
    case "applied":
      return s.status === "applying" ? { status: "applied", applied: a.applied, skipped: a.skipped } : s;
    case "failed":
      if (s.status !== "applying") return s;
      return a.applied.length ? { status: "partial", applied: a.applied, error: a.error } : { status: "ready" };
    case "undo":
      return s.status === "applied" || s.status === "partial" ? { status: "undoing" } : s;
    case "undone":
      return s.status === "undoing" ? { status: "undone" } : s;
    case "undo_failed":
      return s.status === "undoing" ? a.back : s;
  }
}

/** Undo also deletes what Apply created; those are not proposable changes. */
export type UndoStep = Change | { type: "delete_spend"; txnId: string } | { type: "delete_goal"; goalId: string };

/** A new cycle plan creates a whole budget; v1 can't take that back (edit the budget instead). */
export function canUndo(applied: AppliedChange[]): boolean {
  return applied.every((a) => a.change.type !== "plan_cycle");
}

function restoreSide(side: { categoryId?: string; itemId?: string }, amount: number): UndoStep {
  return side.itemId
    ? { type: "update_item", itemId: side.itemId, planned: amount }
    : { type: "set_category_total", categoryId: side.categoryId!, amount };
}

export function undoSteps(applied: AppliedChange[]): UndoStep[] {
  const steps: UndoStep[] = [];
  for (const { change: c, created } of [...applied].reverse()) {
    switch (c.type) {
      case "set_budget_total":
        if (c.before !== undefined) steps.push({ type: "set_budget_total", budgetId: c.budgetId, amount: c.before });
        break;
      case "set_category_total":
        if (c.before !== undefined) steps.push({ type: "set_category_total", categoryId: c.categoryId, amount: c.before });
        break;
      case "add_item":
        if (created?.itemId) steps.push({ type: "delete_item", itemId: created.itemId });
        break;
      case "update_item":
        if (c.before) steps.push({ type: "update_item", itemId: c.itemId, name: c.before.name, planned: c.before.planned });
        break;
      case "delete_item":
        if (c.before) {
          steps.push({ type: "add_item", budgetId: c.before.budgetId, categoryId: c.before.categoryId, name: c.before.name, planned: c.before.planned });
        }
        break;
      case "move_money":
        if (c.before) steps.push(restoreSide(c.to, c.before.to), restoreSide(c.from, c.before.from));
        break;
      case "log_spend":
        if (created?.txnId) steps.push({ type: "delete_spend", txnId: created.txnId });
        break;
      case "add_goal":
        if (created?.goalId) steps.push({ type: "delete_goal", goalId: created.goalId });
        break;
      case "update_goal":
        if (c.before) steps.push({ type: "update_goal", goalId: c.goalId, name: c.before.name, target: c.before.target });
        break;
      case "plan_cycle":
        break;
    }
  }
  return steps;
}
