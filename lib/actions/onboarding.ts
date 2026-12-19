"use server";

import { getAuthedUser } from "@/lib/supabase/server";
import { labelForDate, type ISODate } from "@/lib/budget/period";
import { setBudgetStartDay } from "@/lib/actions/budget-cycle";
import { getBudgetForPeriod, setupBudgetPlan } from "@/lib/actions/budget";
import { markUserAsOnboarded } from "@/lib/actions/profile";

type PlanCategories = Parameters<typeof setupBudgetPlan>[2];

/**
 * Finish onboarding in ONE request: save the start day, create the first
 * budget with its plan (skipped when `plan` is null, i.e. "Skip for now"),
 * and mark the profile onboarded. The steps are the existing actions, run
 * server-side in order; `getAuthedUser`/`createClient` are request-cached, so
 * the user is verified once instead of once per step (each step used to be its
 * own round trip with its own Supabase Auth check). Best-effort like before:
 * a failed step never blocks the next one, and the user is never trapped.
 *
 * `today` is the device's local date (the cycle a date falls in is local).
 * Returns the start day the profile now holds (1 when it could not be saved).
 */
export async function completeOnboarding(input: {
  startDay: number | null;
  today: ISODate;
  plan: { total: number; categories: PlanCategories } | null;
}): Promise<{ startDay: number; planSaved: boolean }> {
  const user = await getAuthedUser();
  if (!user) throw new Error("Unauthorized");

  let startDay = 1;
  if (input.startDay !== null) {
    try {
      const res = await setBudgetStartDay(input.startDay, input.today, { deleteBudgetIds: [], currentEnd: null });
      if (res.ok) startDay = input.startDay;
    } catch {
      /* falls back to the effective day 1, as the DB trigger does */
    }
  }

  let planSaved = false;
  if (input.plan) {
    try {
      // The DB trigger stamps the new budget's range from the saved start day.
      const label = labelForDate(input.today, startDay);
      const budget = await getBudgetForPeriod(label.month, label.year);
      await setupBudgetPlan(budget.id, input.plan.total, input.plan.categories, null);
      planSaved = true;
    } catch {
      /* the Budget tab's empty state offers setup again */
    }
  }

  try {
    await markUserAsOnboarded();
  } catch {
    /* best-effort; the dashboard is still reachable */
  }

  return { startDay, planSaved };
}
