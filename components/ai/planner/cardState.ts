/**
 * AI Planner cards on the phone: a re-check against current data before
 * Apply (the card may be old), the card's state machine (Apply only from
 * ready, Undo only after Apply, so a double tap writes once), and the steps
 * that undo what was applied.
 */
import type { AppliedChange, CardState, Change, CheckResult, OwnedData } from "@/lib/ai/planner/changes";
import { fixedCategory } from "@/lib/budget/fixedCategories";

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
      if (c.type === "delete_item" && it.hasSpends) return `${it.name} has spends now`;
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
      // Cards made before the four-category rule may still name other categories.
      const unknown = c.categories.find((cat) => !fixedCategory(cat.name));
      if (unknown) return `${unknown.name} isn't a category (only Needs, Wants, Savings, Other)`;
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
      case "set_category_total": {
        const back = c.restore ?? c.before;
        if (back !== undefined) steps.push({ type: "set_category_total", categoryId: c.categoryId, amount: back });
        break;
      }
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
      case "move_money": {
        const back = c.restore ?? c.before;
        if (back) steps.push(restoreSide(c.to, back.to), restoreSide(c.from, back.from));
        break;
      }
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

/** A step Apply runs; `of` is the index of the card change it creates ids for (null for helper steps). */
export interface ApplyStep {
  step: UndoStep;
  of: number | null;
}

/**
 * The writes for a card's still-valid changes, in the order the server will
 * accept them (lib/actions/budget.ts): budget totals first; a category grown
 * (grow-only, like editing by hand) before an item that would outgrow it;
 * money moved with each category's own allocation, not its shown total.
 */
export function applySteps(changes: Change[], idb: IdbSnapshot): ApplyStep[] {
  const cats = Object.fromEntries(
    Object.entries(idb.categories).map(([k, v]) => [k, { allocated: v.allocated, itemsPlanned: v.itemsPlanned }]),
  );
  const items = Object.fromEntries(Object.entries(idb.items).map(([k, v]) => [k, { categoryId: v.categoryId, planned: v.planned }]));
  const out: ApplyStep[] = [];
  const grow = (catId: string, delta: number) => {
    const c = cats[catId];
    if (!c) return;
    c.itemsPlanned += delta;
    if (c.itemsPlanned > c.allocated + 0.005) {
      c.allocated = c.itemsPlanned;
      out.push({ step: { type: "set_category_total", categoryId: catId, amount: c.allocated }, of: null });
    }
  };

  const order = [
    ...changes.map((c, i) => [c, i] as const).filter(([c]) => c.type === "set_budget_total"),
    ...changes.map((c, i) => [c, i] as const).filter(([c]) => c.type !== "set_budget_total"),
  ];
  for (const [c, i] of order) {
    switch (c.type) {
      case "set_category_total":
        if (cats[c.categoryId]) cats[c.categoryId].allocated = c.amount;
        out.push({ step: c, of: i });
        break;
      case "add_item":
        grow(c.categoryId, c.planned);
        out.push({ step: c, of: i });
        break;
      case "update_item": {
        const it = items[c.itemId];
        if (c.planned !== undefined && it) {
          grow(it.categoryId, c.planned - it.planned);
          it.planned = c.planned;
        }
        out.push({ step: c, of: i });
        break;
      }
      case "delete_item": {
        const it = items[c.itemId];
        if (it && cats[it.categoryId]) cats[it.categoryId].itemsPlanned -= it.planned;
        out.push({ step: c, of: i });
        break;
      }
      case "move_money": {
        if (c.from.itemId) {
          const it = items[c.from.itemId];
          it.planned -= c.amount;
          cats[it.categoryId].itemsPlanned -= c.amount;
          out.push({ step: { type: "update_item", itemId: c.from.itemId, planned: Math.max(0, it.planned) }, of: i });
        } else {
          const cat = cats[c.from.categoryId!];
          cat.allocated -= c.amount;
          out.push({ step: { type: "set_category_total", categoryId: c.from.categoryId!, amount: Math.max(0, cat.allocated) }, of: i });
        }
        if (c.to.itemId) {
          const it = items[c.to.itemId];
          grow(it.categoryId, c.amount);
          it.planned += c.amount;
          out.push({ step: { type: "update_item", itemId: c.to.itemId, planned: it.planned }, of: i });
        } else {
          const cat = cats[c.to.categoryId!];
          cat.allocated += c.amount;
          out.push({ step: { type: "set_category_total", categoryId: c.to.categoryId!, amount: cat.allocated }, of: i });
        }
        break;
      }
      default:
        out.push({ step: c, of: i });
    }
  }
  return out;
}

/**
 * A card saved while Apply or Undo was running (the app was closed) can't
 * know what was written: show it as interrupted, never as Apply-able again.
 */
export function restoreCardState(state: CardState): CardState {
  if (state.status === "applying" || state.status === "undoing") {
    return { status: "partial", applied: [], error: "This was interrupted. Check your budget before asking again." };
  }
  return state;
}
