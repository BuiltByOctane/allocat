/**
 * Shared setup math for creating a budget in one shot (useSetupBudget: "Start
 * from scratch", the onboarding plan). Pure — id generation is injected for
 * testability.
 */

export interface SetupItem {
  id: string;
  name: string;
  allocation: number;
  linkType?: "asset" | "debt" | null;
  linkId?: string | null;
  /** Durable identity so SMS rules follow the item month to month. */
  templateItemId?: string | null;
}

export interface SetupCategory {
  id: string;
  name: string;
  icon: string | null;
  allocation: number;
  allocationPct: number | null;
  items: SetupItem[];
}

/** Rounded pct-of-total; 0 when pct is null or total is non-positive. */
export function allocationFromPct(pct: number | null, total: number): number {
  return pct !== null && total > 0 ? Math.round((pct / 100) * total) : 0;
}

/** Split `total` into `parts` whole amounts that sum exactly to it (earlier parts get the remainder). */
export function splitEvenly(total: number, parts: number): number[] {
  if (parts <= 0) return [];
  const whole = Math.max(0, Math.round(total));
  const base = Math.floor(whole / parts);
  const remainder = whole - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}

/**
 * Fit item planned amounts inside a category allocation: proportional scale +
 * largest-remainder rounding so the sum lands exactly on the allocation.
 * No-op when the amounts already fit or the allocation is 0.
 */
export function fitItemsToAllocation(
  items: Array<{ planned: number }>,
  allocation: number
): number[] {
  const planned = items.map((i) => i.planned);
  const sum = planned.reduce((a, b) => a + b, 0);
  if (allocation <= 0 || sum <= allocation || sum === 0) return planned;

  const exact = planned.map((p) => (p / sum) * allocation);
  const floored = exact.map(Math.floor);
  let remainder = allocation - floored.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ frac: v - Math.floor(v), i }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floored[i] += 1;
    remainder -= 1;
  }
  return floored;
}
