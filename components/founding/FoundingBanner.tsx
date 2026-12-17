"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useClaimFounding, useIsFoundingMember } from "@/lib/hooks/useFoundingMember";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { track } from "@/lib/analytics/client";
import { FOUNDING_CONFIRMATION, claimErrorCopy } from "@/components/founding/copy";

const DISMISS_KEY = "allocat-founding-banner-dismissed";

function isDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Slim dashboard row announcing Premium + the founding-member offer.
 *
 * Shown only while both `founding_offer_open` and `founding_banner_visible` are
 * on, and the user hasn't claimed. One tap claims; the row then turns into the
 * confirmation until dismissed. Dismissal is per-device (localStorage).
 */
export function FoundingBanner() {
  const flags = useAppFlags();
  const isMember = useIsFoundingMember();
  const haptic = useHaptic();
  const { state, claim } = useClaimFounding("dashboard");
  const [dismissed, setDismissed] = useState(false);

  // localStorage is client-only; server snapshot `true` keeps SSR markup empty.
  const storedDismissed = useSyncExternalStore(
    useCallback(() => () => {}, []),
    isDismissed,
    () => true,
  );

  const claimed = state === "claimed";
  if (dismissed || storedDismissed) return null;
  // Keep the confirmation visible after the claim flips `isMember`.
  if (!claimed && (isMember || !flags.founding_offer_open || !flags.founding_banner_visible)) {
    return null;
  }

  const dismiss = () => {
    haptic.light();
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    if (!claimed) track("founding_banner_dismissed", { surface: "dashboard" });
    setDismissed(true);
  };

  const onClaim = () => {
    haptic.light();
    void claim();
  };

  const error = claimErrorCopy(state);

  return (
    <ul className="list home-promo">
      <li>
        <div className="row">
          <span className="row-icon tone-yellow">
            <Icon name="solar:crown-bold" />
          </span>
          <span className="row-body">
            <span className="row-title">
              {claimed ? (
                FOUNDING_CONFIRMATION
              ) : error ? (
                <span className="text-[var(--muted)]">{error}</span>
              ) : (
                <>
                  Premium is coming. <Link href="/support">Lock founding-member pricing</Link>
                </>
              )}
            </span>
          </span>
          {!claimed && state !== "closed" && (
            <button
              type="button"
              className="btn btn--tinted btn--sm"
              onClick={onClaim}
              disabled={state === "claiming"}
              aria-busy={state === "claiming" || undefined}
            >
              {state === "claiming" ? "…" : "Claim"}
            </button>
          )}
          <button type="button" className="icon-btn icon-btn--sm icon-btn--plain" onClick={dismiss} aria-label="Dismiss">
            <Icon name="solar:close-linear" />
          </button>
        </div>
      </li>
    </ul>
  );
}

export default FoundingBanner;
