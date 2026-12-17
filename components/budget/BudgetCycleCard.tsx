"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import { BudgetCycleSheet } from "@/components/budget/BudgetCycleSheet";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { useHaptic } from "@/lib/hooks/useHaptic";

const DISMISS_KEY = "allocat-cycle-card-dismissed";

function isDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Dashboard discovery row for the budget-cycle start day. Shown only while the
 * user is still on start day 1 (or has never chosen one) and hasn't dismissed
 * it (per-device). A never-chosen account is also asked by the budget setup
 * gate, so dismissal is respected for them too.
 */
export function BudgetCycleCard() {
  const { startDay, startDayChosen, isLoading } = useCurrentPeriod();
  // Unchosen accounts compute as day 1 anyway; spelled out so the intent holds.
  const eligible = !startDayChosen || startDay === 1;
  const haptic = useHaptic();
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);

  // localStorage is client-only; server snapshot `true` keeps SSR markup empty.
  const storedDismissed = useSyncExternalStore(
    useCallback(() => () => {}, []),
    isDismissed,
    () => true,
  );

  // Keep the sheet mounted while open even if a save flips startDay off 1.
  if (!open && (isLoading || !eligible || dismissed || storedDismissed)) return null;

  const dismiss = () => {
    haptic.light();
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setDismissed(true);
  };

  return (
    <>
      {!dismissed && !storedDismissed && eligible && (
        <ul className="list home-promo">
          <li>
            <div className="row">
              <button
                type="button"
                onClick={() => {
                  haptic.light();
                  setOpen(true);
                }}
                className="pressable flex flex-1 min-w-0 items-center gap-3 text-left"
              >
                <span className="row-icon tone-orange">
                  <Icon name="solar:calendar-bold" />
                </span>
                <span className="row-body">
                  <span className="row-title">Salary not on the 1st? Match your budget to payday.</span>
                </span>
              </button>
              <button type="button" className="icon-btn icon-btn--sm icon-btn--plain" onClick={dismiss} aria-label="Dismiss">
                <Icon name="solar:close-linear" />
              </button>
            </div>
          </li>
        </ul>
      )}
      <BudgetCycleSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export default BudgetCycleCard;
