"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { lastCycleHints, type HintItem } from "@/lib/budget/lastCycleHints";
import { useCarryMarker } from "@/lib/hooks/useBudgetCarry";

const reviewedKey = (year: number, month: number) => `allocat-plan-reviewed:${year}-${month}`;

/** The copied plan of this cycle has been looked over: stop comparing. */
export function markPlanReviewed(year: number, month: number): void {
  try {
    localStorage.setItem(reviewedKey(year, month), "1");
  } catch {
    /* storage blocked: the hints show again next time */
  }
}

function isPlanReviewed(year: number, month: number): boolean {
  try {
    return localStorage.getItem(reviewedKey(year, month)) !== null;
  } catch {
    return false;
  }
}

async function itemsOfBudget(budgetId: string): Promise<HintItem[]> {
  const db = getDB();
  const categories = await db.categories.where("budget_id").equals(budgetId).toArray();
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const items = await db.budget_items.where("category_id").anyOf([...names.keys()]).toArray();
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    category: names.get(item.category_id) ?? "",
    templateItemId: item.template_item_id ?? null,
    planned: Number(item.planned_amount),
    actual: Number(item.actual_amount),
  }));
}

/**
 * While a copied plan has not been reviewed on this device: where it came from
 * ("November") and last cycle's spend on the items that were off their plan.
 */
export function useLastCycleHints(
  budgetId: string,
  month: number,
  year: number,
  previous: { id: string; totalBudget: number } | null,
): { label: string; hints: Record<string, number> } | null {
  // Read once, so the lines stay until Edit mode is left.
  const [reviewed] = useState(() => isPlanReviewed(year, month));
  const marker = useCarryMarker(month, year).data ?? null;
  const copied = !reviewed && marker !== null && marker.state !== "undone";
  const { data } = useQuery({
    queryKey: ["lastCycleHints", budgetId, previous?.id],
    enabled: copied && !!budgetId && previous !== null,
    staleTime: 0,
    queryFn: async () => {
      const [current, before] = await Promise.all([itemsOfBudget(budgetId), itemsOfBudget(previous!.id)]);
      return lastCycleHints(current, before, previous!.totalBudget);
    },
  });
  return copied ? { label: marker.sourceLabel, hints: data ?? {} } : null;
}
