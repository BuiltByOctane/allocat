export type PaceTone = "good" | "fast" | "over";

/**
 * Home budget card state. "over" once spending passes the budget; "fast" when
 * the share of the budget used runs more than 10 points ahead of the share of
 * the cycle elapsed; otherwise "good". No budget (≤ 0) is always "good".
 */
export function paceTone(spent: number, budget: number, elapsedFraction: number): PaceTone {
  if (!(budget > 0)) return "good";
  if (spent > budget) return "over";
  const used = spent / budget;
  // Round away float noise so exactly 10 points ahead is not "fast".
  const ahead = Math.round((used - elapsedFraction) * 1e9) / 1e9;
  return ahead > 0.1 ? "fast" : "good";
}
