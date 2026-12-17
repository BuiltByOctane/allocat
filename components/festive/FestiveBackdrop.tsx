"use client";

import type { CSSProperties } from "react";
import { useFestive } from "@/lib/hooks/useFestive";

/**
 * Whole-app seasonal backdrop: a sparse tile of tiny trees, stars, gifts and a
 * snowflake behind every page, at a few percent opacity. The tile is a CSS
 * mask over `var(--text)`, so it follows light/dark automatically and stays a
 * faint texture on the plain v2 background (app/kit/screens/system.css).
 *
 * The layer is a SOLID text-coloured sheet until the mask and opacity apply,
 * so those are inline (never dependent on the stylesheet loading — a stale or
 * missing stylesheet must not paint the whole screen).
 *
 * Motion is a very slow downward drift done with transform on an oversized
 * layer (compositor only — no per-frame repaint), one tile per 60s.
 * Sits at z-index -1, so its parent must be `isolate` (a stacking context).
 */
const LAYER: CSSProperties = {
  opacity: 0.04,
  WebkitMaskImage: 'url("/festive/pattern.svg")',
  maskImage: 'url("/festive/pattern.svg")',
  WebkitMaskSize: "160px 160px",
  maskSize: "160px 160px",
};

export function FestiveBackdrop() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div aria-hidden className="festive-layer festive-fade">
      <div className="festive-backdrop" style={LAYER} />
    </div>
  );
}
