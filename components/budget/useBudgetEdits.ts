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
 * After items change, make sure the category's stored total can hold them: it
 * is raised to the items' planned sum when they outgrow it, and never lowered
 * (a total the user set, e.g. in onboarding with blank items, stays). Other
 * screens and the server's item caps read this total.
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
      // Grow only: a category total the user set (e.g. in onboarding, with
      // blank items) stays; it is raised just enough to fit its items.
      if (planned <= Number(category.allocated_amount)) return;
      await update.mutateAsync({ categoryId: id, allocatedAmount: planned, month, year });
    },
    [update],
  );
}

export interface ItemHome {
  itemId: string;
  categoryId: string;
  /** Position of the category in its budget: picks a legacy category's colour. */
  categoryIndex: number;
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
      const siblings = await db.categories.where("budget_id").equals(budget.id).sortBy("created_at");
      const categoryIndex = Math.max(0, siblings.findIndex((c) => c.id === category.id));
      return { itemId: id, categoryId: category.id, categoryIndex, month: budget.month, year: budget.year };
    },
    enabled: !!itemId,
  });
}

