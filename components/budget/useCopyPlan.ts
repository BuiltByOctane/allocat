"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import {
  budgetKey,
  useAddBudgetCategory,
  useAddBudgetItem,
  useUpdateBudgetItem,
  useUpdateBudgetTotal,
} from "@/lib/hooks/useBudget";
import { useCarryBudget } from "@/lib/hooks/useBudgetCarry";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";
import { findCarrySource, type CarryPeriod } from "@/lib/budget/carry";
import { planCopyInto } from "@/lib/budget/copyPlan";
import { useSyncCategoryAllocation } from "@/components/budget/useBudgetEdits";

/** A budget's categories with their items, from IDB. */
async function readPlan(budgetId: string) {
  const db = getDB();
  const categories = await db.categories.where("budget_id").equals(budgetId).toArray();
  const ids = categories.map((c) => c.id);
  const items = ids.length ? await db.budget_items.where("category_id").anyOf(ids).toArray() : [];
  const byCreated = (a: { created_at: string }, b: { created_at: string }) => (a.created_at < b.created_at ? -1 : 1);
  return categories.sort(byCreated).map((c) => ({
    id: c.id,
    name: c.name,
    items: items
      .filter((i) => i.category_id === c.id)
      .sort(byCreated)
      .map((i) => ({ id: i.id, name: i.name, planned: Number(i.planned_amount) || 0, emoji: i.emoji })),
  }));
}

/**
 * Copy one cycle's plan into another ("Copy November's plan" on an empty
 * cycle, "Copy to this month" from a past one). An empty target goes through
 * the carry machinery (one CARRY_SETUP, keeps durable SMS identity); a target
 * that already has a plan is merged with the existing item mutations - the
 * total and matching items take the source's amounts, missing items are added.
 * `sourceBudgetId` omitted = the nearest earlier cycle with a budget.
 * Resolves false when there was nothing to copy.
 */
export function useCopyPlan() {
  const qc = useQueryClient();
  const carry = useCarryBudget();
  const addCategory = useAddBudgetCategory();
  const addItem = useAddBudgetItem();
  const updateItem = useUpdateBudgetItem();
  const updateTotal = useUpdateBudgetTotal();
  const syncAllocation = useSyncCategoryAllocation();

  return useCallback(
    async (target: CarryPeriod, sourceBudgetId?: string): Promise<boolean> => {
      const carried = await carry.mutateAsync({ ...target, auto: false, sourceBudgetId });
      if (carried.carried) return true;

      const db = getDB();
      const budgets = await db.budgets.toArray();
      let source = sourceBudgetId ? budgets.find((b) => b.id === sourceBudgetId) ?? null : null;
      if (!sourceBudgetId) {
        const counts = new Map<string, number>();
        for (const b of budgets) counts.set(b.id, await db.categories.where("budget_id").equals(b.id).count());
        const nearest = findCarrySource(budgets, counts, target);
        source = nearest ? budgets.find((b) => b.id === nearest.id) ?? null : null;
      }
      const targetRow = budgets.find((b) => b.month === target.month && b.year === target.year);
      if (!source || !targetRow) return false;

      const [sourcePlan, targetPlan] = await Promise.all([readPlan(source.id), readPlan(targetRow.id)]);
      const plan = planCopyInto(
        { total: Number(source.total_budget) || 0, categories: sourcePlan },
        { categories: targetPlan },
      );
      const { month, year } = target;
      const touched = new Set<string>();

      if (plan.total !== Number(targetRow.total_budget)) {
        await updateTotal.mutateAsync({ budgetId: targetRow.id, totalAmount: plan.total, month, year });
      }
      const created = new Map<string, string>();
      for (const name of plan.newCategories) {
        const { id } = await addCategory.mutateAsync({ budgetId: targetRow.id, name, month, year });
        created.set(name, id);
      }
      for (const u of plan.updates) {
        touched.add(u.categoryId);
        await updateItem.mutateAsync({ itemId: u.itemId, updates: { planned_amount: u.planned }, month, year });
      }
      for (const a of plan.adds) {
        const categoryId = a.categoryId ?? created.get(a.categoryName);
        if (!categoryId) continue;
        touched.add(categoryId);
        await addItem.mutateAsync({ categoryId, name: a.name, planned: a.planned, emoji: a.emoji, month, year });
      }
      for (const id of touched) await syncAllocation(id, month, year);

      qc.invalidateQueries({ queryKey: budgetKey(month, year) });
      qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
      return true;
    },
    [qc, carry, addCategory, addItem, updateItem, updateTotal, syncAllocation],
  );
}
