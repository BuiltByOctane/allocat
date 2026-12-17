"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSync } from "@/lib/hooks/useSync";
import {
  useCarryBudget,
  useCarryMarker,
  useUndoCarry,
  useDismissCarryBanner,
} from "@/lib/hooks/useBudgetCarry";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { Icon } from "@/components/ui/Icon";
import { getStartDayChoiceIDB, resolvePeriodIDB } from "@/lib/budget/periodIDB";

/**
 * Global auto-carry: once IDB is hydrated, copy the most recent prior budget
 * into the CURRENT budget cycle if it's still empty — so the dashboard hero populates
 * without the user ever visiting /budget. Shows a one-tap confirm/undo banner.
 * The current cycle is resolved from IDB on every fire (start-day aware).
 * Other (peeked-at) months never auto-carry; they get an explicit CTA in the
 * budget empty state instead. Mounted once in app/(app)/layout.tsx.
 *
 * A never-chosen start day (new account that skipped the question) skips the
 * auto-carry entirely — no prompt, no budget: a 1st-based cycle stamped now is
 * one the user's later pick would have to stretch. The budget page asks.
 */
export function CarryController() {
  const { isHydrated } = useSync();
  const router = useRouter();
  const haptic = useHaptic();

  const [period, setPeriod] = useState(() => {
    const now = new Date();
    return { month: now.getMonth() + 1, year: now.getFullYear() };
  });

  const carry = useCarryBudget();
  const undo = useUndoCarry();
  const dismiss = useDismissCarryBanner();
  const marker = useCarryMarker(period.month, period.year);

  const [undoBlocked, setUndoBlocked] = useState(false);
  const firedRef = useRef<string | null>(null);

  // Fire once per hydration + whenever the cycle rolls over (on the start
  // day) while the PWA stays open (visibilitychange re-check). The sync_meta
  // marker + the Dexie transaction inside useCarryBudget make re-fires
  // idempotent.
  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;

    const fire = async () => {
      // Not marked as fired: the next visibility check retries once chosen.
      if ((await getStartDayChoiceIDB()) === null) return;
      const resolved = await resolvePeriodIDB();
      if (cancelled) return;
      const p = { month: resolved.month, year: resolved.year };
      setPeriod(p);
      const key = `${p.year}-${p.month}`;
      if (firedRef.current === key) return;
      firedRef.current = key;
      carry.mutate({ ...p, auto: true });
    };

    void fire();
    const onVisible = () => {
      if (document.visibilityState === "visible") void fire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
    // carry.mutate is stable; firedRef dedupes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  const showBanner = marker.data?.state === "carried";
  if (!showBanner) return null;

  return (
    <div className="carry-banner" role="status">
      <Icon name="solar:copy-linear" />
      <p className="carry-banner-text">
        {undoBlocked
          ? "Spends already logged. Edit the budget instead."
          : `Budget copied from ${marker.data?.sourceLabel ?? "last month"}`}
      </p>
      <button
        type="button"
        className="btn btn--plain btn--sm"
        onClick={() => {
          haptic.light();
          dismiss.mutate(period);
          router.push("/budget");
        }}
      >
        Edit
      </button>
      {!undoBlocked && (
        <button
          type="button"
          className="btn btn--plain btn--sm"
          aria-busy={undo.isPending}
          disabled={undo.isPending}
          onClick={async () => {
            haptic.light();
            const res = await undo.mutateAsync(period);
            if (res.blocked) setUndoBlocked(true);
            else haptic.success();
          }}
        >
          Undo
        </button>
      )}
      <button
        type="button"
        className="icon-btn icon-btn--sm icon-btn--plain"
        aria-label="Dismiss"
        onClick={() => dismiss.mutate(period)}
      >
        <Icon name="solar:close-linear" />
      </button>
    </div>
  );
}
