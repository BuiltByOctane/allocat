"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/**
 * Whole-app seasonal backdrop: a sparse tile of tiny trees, stars, gifts and a
 * snowflake behind every page, at a few percent opacity. The tile is a CSS
 * mask over `bg-foreground`, so it follows light/dark automatically.
 *
 * Motion is a very slow downward drift done with transform on an oversized
 * layer (compositor only — no per-frame repaint), one tile per 60s.
 * Sits at -z-10, so its parent must be `isolate` (a stacking context):
 * then it paints above the parent's bg-background and below every page.
 */
export function FestiveBackdrop() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div aria-hidden className="festive-fade pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="festive-backdrop absolute inset-x-0 -top-[160px] bottom-0 bg-foreground" />
    </div>
  );
}
