/** An item of a cycle, with what identifies it across cycles. */
export interface HintItem {
  id: string;
  name: string;
  /** Category name. */
  category: string;
  /** Durable identity a copied plan keeps, even when renamed. */
  templateItemId: string | null;
  planned: number;
  actual: number;
}

/** Off its plan by at least this share of the plan... */
const PLAN_SHARE = 0.1;
/** ...and of last cycle's budget (relative, so it works in any currency). */
const BUDGET_SHARE = 0.005;

const same = (text: string) => text.trim().toLowerCase();

/**
 * For a copied plan: what was spent last cycle on the items whose spending was
 * clearly off their plan, by this cycle's item id. Items with nothing logged
 * are left out; that usually means the spend was not tracked.
 */
export function lastCycleHints(
  current: HintItem[],
  previous: HintItem[],
  previousBudget: number,
): Record<string, number> {
  const hints: Record<string, number> = {};
  for (const item of current) {
    const before =
      (item.templateItemId && previous.find((p) => p.templateItemId === item.templateItemId)) ||
      previous.find((p) => same(p.name) === same(item.name) && same(p.category) === same(item.category));
    if (!before || before.actual <= 0) continue;
    const off = Math.abs(before.actual - before.planned);
    if (off >= before.planned * PLAN_SHARE && off >= previousBudget * BUDGET_SHARE) hints[item.id] = before.actual;
  }
  return hints;
}
