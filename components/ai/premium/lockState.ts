import type { AiAccess, AiFeature } from "@/lib/ai/access";

export interface LockState {
  /** No free try left: tapping opens the Premium sheet. */
  locked: boolean;
  /** Badge text on the mode card; null for Premium (or while loading). */
  label: string | null;
  used: boolean;
}

/** What a mode card shows for a free account: tries left, or "Used · Upgrade". */
export function lockState(access: AiAccess | undefined, feature: AiFeature): LockState {
  if (!access || access.premium) return { locked: false, label: null, used: false };
  const { used, limit } = access.trials[feature];
  const left = Math.max(0, limit - used);
  if (left === 0) return { locked: true, label: "Used · Upgrade", used: true };
  if (feature === "chat") return { locked: false, label: `${left} free ${left === 1 ? "message" : "messages"}`, used: false };
  return { locked: false, label: `${left} free ${left === 1 ? "try" : "tries"}`, used: false };
}
