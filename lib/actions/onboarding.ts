"use server";

import { createClient, getAuthedUser } from "@/lib/supabase/server";
import { labelForDate, type ISODate } from "@/lib/budget/period";
import { setBudgetStartDay } from "@/lib/actions/budget-cycle";
import { setupBudgetPlan } from "@/lib/actions/budget";
import { markUserAsOnboarded } from "@/lib/actions/profile";

type PlanCategories = Parameters<typeof setupBudgetPlan>[2];

/**
 * Finish onboarding in ONE request: save the start day, create the first
 * budget with its plan (skipped when `plan` is null, i.e. "Skip for now"),
 * and mark the profile onboarded. `getAuthedUser`/`createClient` are
 * request-cached, so the user is verified once. Round trips are kept short:
 * the onboarded flag runs alongside everything else, and the budget row is a
 * single insert (a brand-new user has none) instead of select, insert and a
 * re-read of its categories. The start day must land before the insert: the
 * period trigger stamps the new budget's range from it. Best-effort: a failed
 * step never blocks the next one, and the user is never trapped.
 *
 * `today` is the device's local date (the cycle a date falls in is local).
 * Returns the start day the profile now holds (1 when it could not be saved).
 */
export async function completeOnboarding(input: {
  startDay: number | null;
  today: ISODate;
  plan: { total: number; categories: PlanCategories } | null;
}): Promise<{ startDay: number; planSaved: boolean }> {
  const t0 = Date.now();
  const marks: string[] = [];
  const mark = (step: string) => marks.push(`${step} ${Date.now() - t0}ms`);

  const user = await getAuthedUser();
  if (!user) throw new Error("Unauthorized");
  mark("auth");

  const onboarded = markUserAsOnboarded().catch(() => {
    /* best-effort; the dashboard is still reachable */
  });

  let startDay = 1;
  if (input.startDay !== null) {
    try {
      const res = await setBudgetStartDay(input.startDay, input.today, { deleteBudgetIds: [], currentEnd: null });
      if (res.ok) startDay = input.startDay;
    } catch {
      /* falls back to the effective day 1, as the DB trigger does */
    }
    mark("startDay");
  }

  let planSaved = false;
  if (input.plan) {
    try {
      // The DB trigger stamps the new budget's range from the saved start day.
      const label = labelForDate(input.today, startDay);
      const budget = await budgetRowId(user.id, label.month, label.year);
      mark("budgetRow");
      // Onboarding run again (or retried after a lost response) must not add a
      // second set of categories to a budget that already has a plan: the
      // existing plan wins.
      if (budget.created || !(await hasCategories(budget.id))) {
        await setupBudgetPlan(budget.id, input.plan.total, input.plan.categories, null);
        planSaved = true;
      }
      mark("plan");
    } catch {
      /* the Budget tab's empty state offers setup again */
    }
  }

  await onboarded;
  mark("onboarded");
  if (process.env.NODE_ENV === "development") console.log(`[onboarding] ${marks.join(" · ")}`);
  return { startDay, planSaved };
}

/** The budget row for this label: one insert for a new user (the period
 *  trigger stamps its range), falling back to the existing row. */
async function budgetRowId(
  userId: string,
  month: number,
  year: number,
): Promise<{ id: string; created: boolean }> {
  const supabase = await createClient();
  const { data: inserted, error } = await supabase
    .from("budgets")
    .insert({ user_id: userId, month, year, total_budget: 0 })
    .select("id")
    .single();
  if (inserted) return { id: inserted.id, created: true };
  const { data: existing } = await supabase
    .from("budgets")
    .select("id")
    .eq("user_id", userId)
    .eq("month", month)
    .eq("year", year)
    .maybeSingle();
  if (existing) return { id: existing.id, created: false };
  throw new Error(error?.message ?? "Couldn't create the budget.");
}

async function hasCategories(budgetId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("budget_id", budgetId);
  return (count ?? 0) > 0;
}
