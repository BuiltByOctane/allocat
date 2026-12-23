/**
 * The Budget screen's URL state (`?month=&year=` picks the cycle, `?category=`
 * the selected card), written without the Next.js router.
 *
 * TabHost paints the Budget tab the moment it is tapped, before the route
 * commits, so the URL can still be /dashboard or /chat while Budget is on
 * screen. A relative `router.push("?month=...")` then lands on the wrong route,
 * and every router push waits for an RSC round trip to the server: on a slow
 * or lost connection (the native shell offline, a dev server that moved) the
 * pick did nothing at all. Native `history.pushState` / `replaceState` are
 * synced by Next.js into `usePathname` / `useSearchParams` with no request, so
 * switching cycles is instant and works offline (the data comes from IDB).
 */

export const BUDGET_PATH = "/budget";

/** The Budget tab showing one cycle, by its label. */
export function budgetCycleHref(month: number, year: number): string {
  return `${BUDGET_PATH}?month=${month}&year=${year}`;
}

/** The Budget tab with `category` selected, keeping the other params (the viewed cycle). */
export function budgetCategoryHref(search: string, category: string): string {
  const params = new URLSearchParams(search);
  params.set("category", category);
  return `${BUDGET_PATH}?${params.toString()}`;
}

/** Show `href` (a Budget URL) through the browser history, no server round trip. */
export function showBudgetUrl(href: string, mode: "push" | "replace" = "push"): void {
  if (mode === "replace") window.history.replaceState(null, "", href);
  else window.history.pushState(null, "", href);
}
