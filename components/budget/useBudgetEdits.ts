"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { useUpdateCategoryAllocation } from "@/lib/hooks/useBudget";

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

/**
 * Items carry the plan now, so after items change a category's stored
 * allocation follows the sum of its items' planned amounts (other screens —
 * the SMS/quick-log "new item" sheet, the server's item caps — still read it).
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

