"use client";

import { useTour } from "@/lib/tour/useTour";
import { Icon } from "@/components/ui/Icon";

/**
 * Upfront opt-in for the onboarding tour. Instead of auto-starting the driver.js
 * walkthrough (which could appear underneath the native "Transaction alerts"
 * setup modal), we ask once whether the user wants a tour. The page tours stay
 * gated (`asked === false`) until this is answered — and since this sheet sits
 * below the opaque NativeSetup gate (z 61 < z 100), it only becomes reachable
 * after that modal is dismissed, so the tour can never start beneath it.
 *
 * A static kit sheet (not vaul): it must be answered, so there is no drag or
 * backdrop dismiss.
 */
export function TourPrompt() {
  const tour = useTour();

  // Wait for localStorage to load; only show to users who haven't been asked.
  if (!tour.hydrated || tour.asked) return null;

  return (
    <>
      <div className="sheet-backdrop" aria-hidden />
      <section className="sheet tour-ask" role="dialog" aria-modal="true" aria-labelledby="tour-ask-title">
        <div className="sheet-handle" aria-hidden />
        <span className="gate-art" aria-hidden>
          <Icon name="solar:map-point-wave-bold" />
        </span>
        <h2 id="tour-ask-title" className="sheet-title">
          Take a quick tour?
        </h2>
        <p className="sheet-text">
          We can walk you through Home, your budget, wealth and more. It only takes a
          minute - or skip it and explore on your own.
        </p>

        <div className="sheet-actions">
          <button type="button" onClick={() => tour.answerPrompt(true)} className="btn btn--primary">
            Yes, show me around
          </button>
          <button type="button" onClick={() => tour.answerPrompt(false)} className="btn btn--gray">
            No thanks
          </button>
        </div>
      </section>
    </>
  );
}
