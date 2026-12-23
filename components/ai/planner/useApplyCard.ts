"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { useEnqueue } from "@/lib/hooks/useSync";
import { invalidateAfterSpend } from "@/lib/hooks/useDashboard";
import {
  useAddBudgetItem,
  useDeleteBudgetItem,
  useEnsureBudgetRow,
  useSetupBudget,
  useUpdateBudgetItem,
  useUpdateBudgetTotal,
  useUpdateCategoryAllocation,
} from "@/lib/hooks/useBudget";
import { useAddGoal, useDeleteGoal, useUpdateGoal } from "@/lib/hooks/useGoals";
import { useDeleteSms } from "@/lib/hooks/useSmsTransactions";
import { applyQuickSpend } from "@/lib/hooks/quickSpend";
import { getBudgetForPeriodIDB, resolvePeriodIDB } from "@/lib/budget/periodIDB";
import { addDays, toISODate } from "@/lib/budget/period";
import { fixedCategory } from "@/lib/budget/fixedCategories";
import type { AppliedChange, CardState, Change, ChangeCard } from "@/lib/ai/planner/changes";
import { applySteps, checkChanges, undoSteps, type IdbSnapshot, type UndoStep } from "./cardState";

/**
 * Applies a Planner card through the same offline-first hooks the app uses
 * when you edit by hand (IDB first, then the sync queue), after re-checking
 * it against what is on the phone now. Changes run in order; the first
 * failure stops the rest and keeps what was written so Undo can take it back.
 */

/** A temp id Apply created may have been swapped for the real one by sync. */
async function resolveId(id: string): Promise<string> {
  if (!id.startsWith("temp_")) return id;
  return (await getDB().id_map.get(id))?.realId ?? id;
}

/** Current IDB data in the shape the server reads (`OwnedData`). */
export async function loadSnapshot(): Promise<IdbSnapshot> {
  const db = getDB();
  const [budgets, categories, items, assets] = await Promise.all([
    db.budgets.toArray(),
    db.categories.toArray(),
    db.budget_items.toArray(),
    db.assets.toArray(),
  ]);
  const snap: IdbSnapshot = { budgets: {}, categories: {}, items: {}, goals: {}, cycleOffsets: {} };
  for (const c of categories) {
    const mine = items.filter((i) => i.category_id === c.id);
    const planned = mine.reduce((s, i) => s + (Number(i.planned_amount) || 0), 0);
    const allocated = Number(c.allocated_amount) || 0;
    snap.categories[c.id] = { budgetId: c.budget_id, name: c.name, total: Math.max(allocated, planned), allocated, itemsPlanned: planned };
    for (const i of mine) {
      snap.items[i.id] = {
        budgetId: c.budget_id,
        categoryId: c.id,
        name: i.name,
        planned: Number(i.planned_amount) || 0,
        hasSpends: (Number(i.actual_amount) || 0) > 0,
      };
    }
  }
  for (const b of budgets) {
    const empty = !Object.values(snap.categories).some((c) => c.budgetId === b.id);
    snap.budgets[b.id] = { month: b.month, year: b.year, total: Number(b.total_budget) || 0, empty };
  }
  for (const a of assets) {
    if ((a as { is_goal?: boolean }).is_goal && !a.achieved_at) {
      snap.goals[a.id] = { name: a.name, target: Number((a as { target_amount?: number }).target_amount) || 0 };
    }
  }
  const today = toISODate(new Date());
  const current = await resolvePeriodIDB(today);
  const next = await resolvePeriodIDB(addDays(current.end, 1));
  const [cur, nxt] = await Promise.all([getBudgetForPeriodIDB(current, today), getBudgetForPeriodIDB(next, next.start)]);
  if (cur) snap.cycleOffsets[0] = cur.id;
  if (nxt) snap.cycleOffsets[1] = nxt.id;
  return snap;
}

export function useApplyCard() {
  const qc = useQueryClient();
  const enqueue = useEnqueue();
  const updateTotal = useUpdateBudgetTotal();
  const updateAllocation = useUpdateCategoryAllocation();
  const addItem = useAddBudgetItem();
  const updateItem = useUpdateBudgetItem();
  const deleteItem = useDeleteBudgetItem();
  const addGoal = useAddGoal();
  const updateGoal = useUpdateGoal();
  const deleteGoal = useDeleteGoal();
  const deleteSms = useDeleteSms();
  const ensureRow = useEnsureBudgetRow();
  const setup = useSetupBudget();

  /** Runs one change (or undo step); returns what it created. */
  const run = useCallback(
    async (c: UndoStep, snap: IdbSnapshot): Promise<AppliedChange["created"]> => {
      const labelOf = (budgetId: string) => snap.budgets[budgetId] ?? { month: 0, year: 0 };
      const itemLabel = (itemId: string) => labelOf(snap.items[itemId]?.budgetId ?? "");
      const catLabel = (categoryId: string) => labelOf(snap.categories[categoryId]?.budgetId ?? "");
      switch (c.type) {
        case "set_budget_total": {
          const { month, year } = labelOf(c.budgetId);
          await updateTotal.mutateAsync({ budgetId: c.budgetId, totalAmount: c.amount, month, year });
          return undefined;
        }
        case "set_category_total": {
          const { month, year } = catLabel(c.categoryId);
          await updateAllocation.mutateAsync({ categoryId: c.categoryId, allocatedAmount: c.amount, month, year });
          return undefined;
        }
        case "add_item": {
          const { month, year } = labelOf(c.budgetId);
          const created = await addItem.mutateAsync({ categoryId: c.categoryId, name: c.name, planned: c.planned, month, year });
          return { itemId: created.id };
        }
        case "update_item": {
          const itemId = await resolveId(c.itemId);
          const { month, year } = itemLabel(itemId);
          const updates: { name?: string; planned_amount?: number } = {};
          if (c.name !== undefined) updates.name = c.name;
          if (c.planned !== undefined) updates.planned_amount = c.planned;
          await updateItem.mutateAsync({ itemId, updates, month, year });
          return undefined;
        }
        case "delete_item": {
          const itemId = await resolveId(c.itemId);
          // Undo of an added item: keep it if spends were logged on it since.
          if (snap.items[itemId]?.hasSpends) return undefined;
          const { month, year } = itemLabel(itemId);
          await deleteItem.mutateAsync({ itemId, month, year });
          return undefined;
        }
        case "move_money": {
          const fromNow = c.from.itemId ? snap.items[c.from.itemId].planned : snap.categories[c.from.categoryId!].total;
          const toNow = c.to.itemId ? snap.items[c.to.itemId].planned : snap.categories[c.to.categoryId!].total;
          await run(sideStep(c.from, fromNow - c.amount), snap);
          await run(sideStep(c.to, toNow + c.amount), snap);
          return undefined;
        }
        case "log_spend": {
          const { txnId } = await applyQuickSpend(
            { itemId: c.itemId, amount: c.amount, label: c.label, occurredAt: c.date },
            { enqueue },
          );
          return { txnId };
        }
        case "add_goal": {
          const created = await addGoal.mutateAsync({ name: c.name, targetAmount: c.target });
          return { goalId: created.id };
        }
        case "update_goal": {
          const updates: { name?: string; target_amount?: number } = {};
          if (c.name !== undefined) updates.name = c.name;
          if (c.target !== undefined) updates.target_amount = c.target;
          await updateGoal.mutateAsync({ id: await resolveId(c.goalId), updates });
          return undefined;
        }
        case "plan_cycle": {
          const period = await resolvePeriodIDB(
            c.offset === 0 ? toISODate(new Date()) : addDays((await resolvePeriodIDB(toISODate(new Date()))).end, 1),
          );
          const budgetId = await ensureRow(period.month, period.year);
          await setup.mutateAsync({
            budgetId,
            month: period.month,
            year: period.year,
            totalBudget: c.total,
            templateId: null,
            categories: c.categories.map((cat) => ({
              id: crypto.randomUUID(),
              name: cat.name,
              icon: fixedCategory(cat.name)?.emoji ?? null,
              allocation: cat.total,
              allocationPct: null,
              items: cat.items.map((i) => ({ id: crypto.randomUUID(), name: i.name, allocation: i.planned })),
            })),
          });
          return { budgetId };
        }
        case "delete_spend":
          await deleteSms.mutateAsync(c.txnId);
          return undefined;
        case "delete_goal":
          await deleteGoal.mutateAsync(await resolveId(c.goalId));
          return undefined;
      }
    },
    [addGoal, addItem, deleteGoal, deleteItem, deleteSms, enqueue, ensureRow, setup, updateAllocation, updateGoal, updateItem, updateTotal],
  );

  const refresh = useCallback(() => {
    invalidateAfterSpend(qc);
    void qc.invalidateQueries({ queryKey: ["goals"] });
  }, [qc]);

  /** Applies the card's still-valid changes; never throws. */
  const apply = useCallback(
    async (card: ChangeCard): Promise<CardState> => {
      const done = new Map<number, AppliedChange>();
      const appliedList = () => [...done.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
      try {
        const snap = await loadSnapshot();
        const checked = checkChanges(card.changes, snap);
        const ok = checked.filter((r) => r.status === "ok").map((r) => r.change);
        for (const { step, of } of applySteps(ok, snap)) {
          const created = await run(step, snap);
          if (of === null) continue;
          const merged = { ...done.get(of)?.created, ...created };
          done.set(of, Object.keys(merged).length ? { change: ok[of], created: merged } : { change: ok[of] });
        }
        return { status: "applied", applied: appliedList(), skipped: checked.filter((r) => r.status === "skip") };
      } catch (error) {
        console.error("[planner] apply failed", error instanceof Error ? error.message : error);
        const applied = appliedList();
        return applied.length ? { status: "partial", applied, error: "Some changes couldn't be made." } : { status: "ready" };
      } finally {
        refresh();
      }
    },
    [refresh, run],
  );

  /** Takes back what Apply wrote, last first. Returns the state to show. */
  const undo = useCallback(
    async (state: Extract<CardState, { status: "applied" | "partial" }>): Promise<CardState> => {
      try {
        const snap = await loadSnapshot();
        for (const step of undoSteps(state.applied)) await run(step, snap);
        return { status: "undone" };
      } catch (error) {
        console.error("[planner] undo failed", error instanceof Error ? error.message : error);
        return state;
      } finally {
        refresh();
      }
    },
    [refresh, run],
  );

  return { apply, undo };
}

function sideStep(side: { categoryId?: string; itemId?: string }, amount: number): Change {
  return side.itemId
    ? { type: "update_item", itemId: side.itemId, planned: Math.max(0, amount) }
    : { type: "set_category_total", categoryId: side.categoryId!, amount: Math.max(0, amount) };
}
