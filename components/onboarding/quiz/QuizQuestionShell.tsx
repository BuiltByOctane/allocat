"use client";

import type { ReactNode } from "react";

export interface QuizQuestionShellProps {
  /** e.g. "Question 1 of 5". */
  eyebrow: string;
  title: ReactNode;
  /** At most one reassurance line per screen - enforced by only exposing a
   *  single optional prop rather than free-form children. */
  reassurance?: string;
  onSkip: () => void;
  /** The option list / chip grid. */
  children: ReactNode;
  /** The step's own primary button (multi-select Next, amount), shown above Skip. */
  footer?: ReactNode;
}

/**
 * Quiz step content (allocat-design onboarding .ob-q): kicker, title, the
 * answers, a reassurance line and bottom actions. Renders a fragment — the
 * deck's `.ob-slide.ob-q` section is the layout box, and the rise-in animation
 * targets its direct children.
 */
export function QuizQuestionShell({
  eyebrow,
  title,
  reassurance,
  onSkip,
  children,
  footer,
}: QuizQuestionShellProps) {
  return (
    <>
      <p className="ob-kicker">{eyebrow}</p>
      <h1 className="ob-q-title">{title}</h1>
      {children}
      {reassurance ? <p className="ob-reassure">{reassurance}</p> : null}
      <div className="ob-actions btn-stack">
        {footer}
        <button className="btn btn--plain" type="button" onClick={onSkip}>
          Skip
        </button>
      </div>
    </>
  );
}
