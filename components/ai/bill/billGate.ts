/** Why Bill log can't run right now, if it can't (each state has its own copy). */
export type BillGate = "flag-off" | "load-failed" | "no-plan" | "ok";

export function billGate(i: { billEnabled: boolean; aiEnabled: boolean; hasPlan: boolean; loadFailed?: boolean }): BillGate {
  if (!i.billEnabled || !i.aiEnabled) return "flag-off";
  if (i.loadFailed) return "load-failed";
  if (!i.hasPlan) return "no-plan";
  return "ok";
}
