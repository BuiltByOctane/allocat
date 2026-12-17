"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useReducedMotion } from "motion/react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { Icon } from "@/components/ui/Icon";

export interface DeckSlide {
  key: string;
  /** Accessible name for the slide region. */
  label: string;
  /** Slide layout class: "ob-teach" (tour) or "ob-q" (quiz step). */
  className: string;
  content: ReactNode;
  /** Tour only: replaces the footer's Next/Skip (the final invite slide). */
  actions?: ReactNode;
}

/** Imperative navigation, for callers (e.g. the quiz) that need to advance a
 *  slide programmatically from inside a screen's own tap handler. */
export interface OnboardingDeckHandle {
  next: () => void;
  back: () => void;
  goTo: (i: number) => void;
}

export interface OnboardingDeckProps {
  slides: DeckSlide[];
  /** "tour": page dots + Next/Skip anchored at the bottom, swipeable.
   *  "quiz": a segmented progress track in the top bar; each step renders its
   *  own actions and advances by answering. */
  variant: "tour" | "quiz";
}

const EXIT_MS = 320;

/**
 * v2 onboarding deck (allocat-design/onboarding.html): back button + quiz
 * progress on top, a stage whose slides slide/fade in by direction, and the
 * tour footer. Honors prefers-reduced-motion (no slide/exit animation).
 */
export const OnboardingDeck = forwardRef<OnboardingDeckHandle, OnboardingDeckProps>(
  function OnboardingDeck({ slides, variant }, ref) {
    const reduce = useReducedMotion();
    const haptic = useHaptic();
    const [state, setState] = useState<{ page: number; dir: number; first: boolean }>({
      page: 0,
      dir: 1,
      first: true,
    });
    const [exiting, setExiting] = useState<{ page: number; dir: number } | null>(null);
    const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const last = slides.length - 1;
    const current = Math.max(0, Math.min(state.page, last));
    const slide = slides[current];
    const tour = variant === "tour";

    const goTo = (i: number, dir = i >= current ? 1 : -1) => {
      if (i < 0 || i > last || i === current) return;
      haptic.selection();
      if (!reduce) {
        if (exitTimer.current) clearTimeout(exitTimer.current);
        setExiting({ page: current, dir });
        exitTimer.current = setTimeout(() => setExiting(null), EXIT_MS);
      }
      setState({ page: i, dir, first: false });
    };
    const paginate = (delta: number) => goTo(current + delta, delta);

    useEffect(() => () => {
      if (exitTimer.current) clearTimeout(exitTimer.current);
    }, []);

    useImperativeHandle(ref, () => ({
      next: () => paginate(1),
      back: () => paginate(-1),
      goTo: (i: number) => goTo(i),
    }));

    // Arrow keys: forward only through the tour (quiz steps advance by answering).
    const navRef = useRef({ paginate, canSwipeNext: false });
    useEffect(() => {
      navRef.current = { paginate, canSwipeNext: tour && !slide.actions };
    });
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        const t = e.target as HTMLElement | null;
        if (t?.closest("input, textarea")) return;
        if (e.key === "ArrowRight" && navRef.current.canSwipeNext) navRef.current.paginate(1);
        if (e.key === "ArrowLeft") navRef.current.paginate(-1);
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, []);

    // Swipe between tour slides.
    const swipeStartX = useRef<number | null>(null);

    const enterClass = state.first ? "is-first" : state.dir > 0 ? "is-enter-next" : "is-enter-prev";
    const exitSlide = exiting && exiting.page !== current ? slides[exiting.page] : null;

    const dots = slides.map((s, i) => (
      <button
        key={s.key}
        type="button"
        className={`ob-dot${i < current ? " is-done" : ""}`}
        aria-label={`Go to step ${i + 1}`}
        aria-current={i === current ? "step" : undefined}
        onClick={() => goTo(i)}
      >
        <span />
      </button>
    ));

    return (
      <main className="ob">
        <header className="nav ob-top">
          <button
            className={`icon-btn${current === 0 ? " is-hidden" : ""}`}
            type="button"
            aria-label="Back"
            tabIndex={current === 0 ? -1 : 0}
            onClick={() => paginate(-1)}
          >
            <Icon name="solar:alt-arrow-left-linear" />
          </button>
          {tour ? (
            <span className="nav-spacer" />
          ) : (
            <nav className="ob-progress" aria-label="Quiz progress">
              {dots}
            </nav>
          )}
          <span className="ob-top-spacer" aria-hidden="true" />
        </header>

        <div
          className="ob-stage"
          aria-live="polite"
          onPointerDown={(e) => {
            swipeStartX.current = tour ? e.clientX : null;
          }}
          onPointerUp={(e) => {
            if (swipeStartX.current === null) return;
            const dx = e.clientX - swipeStartX.current;
            swipeStartX.current = null;
            if (dx < -70 && !slide.actions) paginate(1);
            else if (dx > 70) paginate(-1);
          }}
        >
          {/* The outgoing slide keeps its key, so it stays mounted (no restart)
              while it animates out beside the incoming one. */}
          {exitSlide ? (
            <section
              key={exitSlide.key}
              className={`ob-slide ${exitSlide.className} ${exiting!.dir > 0 ? "is-exit-next" : "is-exit-prev"}`}
              aria-hidden="true"
            >
              {exitSlide.content}
            </section>
          ) : null}
          <section key={slide.key} className={`ob-slide ${slide.className} ${enterClass}`} aria-label={slide.label}>
            {slide.content}
          </section>
        </div>

        {tour ? (
          <footer className="ob-foot">
            <nav className="ob-dots" aria-label="Onboarding progress">
              {dots}
            </nav>
            <div className="btn-stack">
              {slide.actions ?? (
                <>
                  <button className="btn btn--primary" type="button" onClick={() => paginate(1)}>
                    Next
                  </button>
                  <button className="btn btn--plain" type="button" onClick={() => goTo(last)}>
                    Skip
                  </button>
                </>
              )}
            </div>
          </footer>
        ) : null}
      </main>
    );
  }
);
