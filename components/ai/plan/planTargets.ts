import type { OwnedData } from "@/lib/ai/planner/changes";
import type { PlanTarget } from "@/lib/ai/planner/questions";

type Range = { start: string; end: string };

/**
 * Budget planning step 0: which cycles can be planned. With no plan this
 * cycle, only this cycle is offered (as a fresh plan). Otherwise this cycle
 * is adjusted with item changes, and the next cycle is offered too: a fresh
 * plan when it is empty or has no row yet, else adjusted like this one.
 */
export function planTargets(
  snap: Pick<OwnedData, "budgets" | "cycleOffsets">,
  periods: { current: Range; next: Range },
): PlanTarget[] {
  const empty = (offset: 0 | 1) => {
    const id = snap.cycleOffsets[offset];
    return !id || !snap.budgets[id] || snap.budgets[id].empty;
  };
  if (empty(0)) return [{ offset: 0, fresh: true, ...periods.current }];
  return [
    { offset: 0, fresh: false, ...periods.current },
    { offset: 1, fresh: empty(1), ...periods.next },
  ];
}

/** Same cycle and mode: going back to step 0 and picking it again reuses the loaded questions. */
export function sameTarget(a: PlanTarget | null, b: PlanTarget): boolean {
  return !!a && a.offset === b.offset && a.fresh === b.fresh && a.start === b.start && a.end === b.end;
}
