"use client";

import type { CSSProperties } from "react";
import { useFestive } from "@/lib/hooks/useFestive";

/**
 * Whole-app seasonal backdrop: a sparse tile of tiny trees, stars, gifts and a
 * snowflake behind every page, at a few percent opacity. The tile is a CSS
 * mask over `bg-foreground`, so it follows light/dark automatically.
 *
 * The layer is a SOLID foreground-colored sheet until the mask and opacity
 * apply, so those are inline (never dependent on globals.css loading — a stale
 * or missing stylesheet must not paint the whole screen). globals.css only adds
 * the dark-mode opacity tweak and the drift animation.
 *
 * Motion is a very slow downward drift done with transform on an oversized
 * layer (compositor only — no per-frame repaint), one tile per 60s.
 * Sits at -z-10, so its parent must be `isolate` (a stacking context):
 * then it paints above the parent's bg-background and below every page.
 */
const LAYER: CSSProperties = {
  opacity: 0.05,
  WebkitMaskImage: 'url("/festive/pattern.svg")',
  maskImage: 'url("/festive/pattern.svg")',
  WebkitMaskSize: "160px 160px",
  maskSize: "160px 160px",
};

export function FestiveBackdrop() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div aria-hidden className="festive-fade pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="festive-backdrop absolute inset-x-0 -top-[160px] bottom-0 bg-foreground" style={LAYER} />
    </div>
  );
}
