"use client";

import type { ReactNode } from "react";
import { Icon, type SolarIconName } from "@/components/ui/Icon";

export interface OnboardingCardProps {
  /** Brand chip label, e.g. "Budget". */
  eyebrow: string;
  /** Bold Solar icon in the chip. */
  icon: SolarIconName;
  title: ReactNode;
  body: ReactNode;
  /** Mini feature preview rendered above the copy. */
  visual?: ReactNode;
  /** Extra content (e.g. tag chips) rendered below the body. */
  footer?: ReactNode;
}

/**
 * Tour slide content (allocat-design onboarding .ob-teach): a feature preview
 * over a centred chip, large title and body. Renders a fragment — the deck's
 * `.ob-slide.ob-teach` section is the layout box, and the rise-in animation
 * targets its direct children.
 */
export function OnboardingCard({ eyebrow, icon, title, body, visual, footer }: OnboardingCardProps) {
  return (
    <>
      {visual ? <div className="ob-visual">{visual}</div> : null}
      <div className="ob-copy">
        <span className="chip chip--brand ob-eyebrow">
          <Icon name={icon} />
          {eyebrow}
        </span>
        <h1 className="ob-title">{title}</h1>
        <p className="ob-body">{body}</p>
        {footer}
      </div>
    </>
  );
}
