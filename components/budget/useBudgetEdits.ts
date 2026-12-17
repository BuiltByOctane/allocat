"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { useEnqueue } from "@/lib/hooks/useSync";
import { budgetKey, useUpdateCategoryAllocation } from "@/lib/hooks/useBudget";
import { DASHBOARD_KEY } from "@/lib/hooks/useDashboard";

/**
 * Budget-tab write helpers that the old category detail screen did inline
 * (direct IDB write + sync enqueue, same payloads), plus the item → category
 * lookup the item page needs. Data hooks in lib/hooks stay untouched.
 */

async function resolveId(table: "categories" | "budget_items", id: string): Promise<string | null> {
  const db = getDB();
  const row = await db[table].get(id);
  if (row) return row.id;
  const mapped = await db.id_map.get(id);
  if (!mapped?.realId) return null;
  return (await db[table].get(mapped.realId))?.id ?? null;
}

function useInvalidateBudget() {
  const qc = useQueryClient();
  return useCallback(
    (month: number, year: number) => {
      qc.invalidateQueries({ queryKey: budgetKey(month, year) });
      qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
      qc.invalidateQueries({ queryKey: ["categoryData"] });
      qc.invalidateQueries({ queryKey: ["categoryItems"] });
    },
    [qc],
  );
}

/**
 * Items carry the plan now, so after items change a category's stored
 * allocation follows the sum of its items' planned amounts (other screens —
 * the SMS/quick-log "new item" sheet, templates — still read it).
 */
export function useSyncCategoryAllocation() {
  const update = useUpdateCategoryAllocation();
  return useCallback(
    async (categoryId: string, month: number, year: number) => {
      const id = await resolveId("categories", categoryId);
      if (!id) return;
      const db = getDB();
      const [category, items] = await Promise.all([
        db.categories.get(id),
        db.budget_items.where("category_id").equals(id).toArray(),
      ]);
      if (!category) return;
      const planned = items.reduce((sum, item) => sum + Number(item.planned_amount), 0);
      if (Number(category.allocated_amount) === planned) return;
      await update.mutateAsync({ categoryId: id, allocatedAmount: planned, month, year });
    },
    [update],
  );
}

export function useRenameCategory() {
  const enqueue = useEnqueue();
  const invalidate = useInvalidateBudget();
  return useCallback(
    async (categoryId: string, name: string, month: number, year: number) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const db = getDB();
      await db.categories.update(categoryId, { name: trimmed, updated_at: new Date().toISOString() });
      await enqueue({
        table: "categories",
        operation: "UPDATE",
        recordId: categoryId,
        payload: { categoryId, updates: { name: trimmed } },
      });
      invalidate(month, year);
    },
    [enqueue, invalidate],
  );
}

export function useDeleteCategory() {
  const enqueue = useEnqueue();
  const invalidate = useInvalidateBudget();
  return useCallback(
    async (categoryId: string, month: number, year: number) => {
      const db = getDB();
      const itemIds = (await db.budget_items.where("category_id").equals(categoryId).toArray()).map((i) => i.id);
      await db.budget_items.bulkDelete(itemIds);
      await db.categories.delete(categoryId);
      await enqueue({ table: "categories", operation: "DELETE", recordId: categoryId, payload: { categoryId } });
      invalidate(month, year);
    },
    [enqueue, invalidate],
  );
}

export interface ItemHome {
  itemId: string;
  categoryId: string;
  month: number;
  year: number;
}

/** Which category + budget cycle an item belongs to (IDB; follows temp → real ids). */
export function useItemHome(itemId: string) {
  return useQuery({
    queryKey: ["budgetItemHome", itemId],
    queryFn: async (): Promise<ItemHome | null> => {
      const id = await resolveId("budget_items", itemId);
      if (!id) return null;
      const db = getDB();
      const item = await db.budget_items.get(id);
      if (!item) return null;
      const category = await db.categories.get(item.category_id);
      if (!category) return null;
      const budget = await db.budgets.get(category.budget_id);
      if (!budget) return null;
      return { itemId: id, categoryId: category.id, month: budget.month, year: budget.year };
    },
    enabled: !!itemId,
  });
}

