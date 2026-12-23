"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { Icon } from "@/components/ui/Icon";
import { useSheetBackClose } from "@/lib/native/sheetRegistry";

export interface DeckSlide {
  key: string;
  /** Accessible name for the step region. */
  label: string;
  /** Extra layout class on the `.ob-slide.ob-q` section. */
  className?: string;
  content: ReactNode;
}

export interface OnboardingDeckProps {
  slides: DeckSlide[];
  /** Index of the step on screen. */
  current: number;
  /** 1 = the step came from the right (forward), -1 = from the left (back). */
  dir: 1 | -1;
  /** Back chevron, ArrowLeft and the Android back button. Hidden when absent. */
  onBack?: () => void;
  /** Progress track (e.g. step 2 of 4 → { index: 0, total: 3 }); none when absent. */
  progress?: { index: number; total: number };
}

const EXIT_MS = 320;

/**
 * Onboarding frame (allocat-design/onboarding.html): back chevron + progress
 * track on top, then a stage whose steps slide in by direction while the
 * outgoing one slides out. Controlled - the flow owns the step. Honours
 * prefers-reduced-motion (no slide/exit animation).
 */
export function OnboardingDeck({ slides, current, dir, onBack, progress }: OnboardingDeckProps) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState({ page: current, first: true });
  const [exiting, setExiting] = useState<{ page: number; dir: 1 | -1 } | null>(null);

  // A new step: remember the outgoing one so it can animate out beside it.
  if (shown.page !== current) {
    setExiting(reduce ? null : { page: shown.page, dir });
    setShown({ page: current, first: false });
  }

  useEffect(() => {
    if (!exiting) return;
    const t = setTimeout(() => setExiting(null), EXIT_MS);
    return () => clearTimeout(t);
  }, [exiting]);

  // Android back steps back instead of leaving onboarding.
  useSheetBackClose(!!onBack, onBack ?? noop);

  useEffect(() => {
    if (!onBack) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea")) return;
      if (e.key === "ArrowLeft") onBack();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onBack]);

  const slide = slides[Math.max(0, Math.min(current, slides.length - 1))];
  const enterClass = shown.first ? "is-first" : dir > 0 ? "is-enter-next" : "is-enter-prev";
  const exitSlide = exiting && exiting.page !== current ? slides[exiting.page] : null;

  return (
    <main className="ob">
      <header className="nav ob-top">
        <button
          className={`icon-btn${onBack ? "" : " is-hidden"}`}
          type="button"
          aria-label="Back"
          aria-hidden={onBack ? undefined : true}
          tabIndex={onBack ? 0 : -1}
          onClick={onBack}
        >
          <Icon name="solar:alt-arrow-left-linear" />
        </button>
        {progress ? (
          <div
            className="ob-progress"
            role="progressbar"
            aria-label="Setup progress"
            aria-valuemin={1}
            aria-valuemax={progress.total}
            aria-valuenow={progress.index + 1}
            aria-valuetext={`Step ${progress.index + 1} of ${progress.total}`}
          >
            {Array.from({ length: progress.total }, (_, i) => (
              <span
                key={i}
                className={`ob-dot${i < progress.index ? " is-done" : ""}${i === progress.index ? " is-current" : ""}`}
              >
                <span />
              </span>
            ))}
          </div>
        ) : (
          <span className="nav-spacer" />
        )}
        <span className="ob-top-spacer" aria-hidden="true" />
      </header>

      <div className="ob-stage" aria-live="polite">
        {/* The outgoing step keeps its key, so it stays mounted (no restart)
            while it animates out beside the incoming one. */}
        {exitSlide ? (
          <section
            key={exitSlide.key}
            className={`ob-slide ob-q ${exitSlide.className ?? ""} ${exiting!.dir > 0 ? "is-exit-next" : "is-exit-prev"}`}
            aria-hidden="true"
            inert
          >
            {exitSlide.content}
          </section>
        ) : null}
        <section key={slide.key} className={`ob-slide ob-q ${slide.className ?? ""} ${enterClass}`} aria-label={slide.label}>
          {slide.content}
        </section>
      </div>
    </main>
  );
}

function noop() {}
