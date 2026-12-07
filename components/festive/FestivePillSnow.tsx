"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/**
 * A snow cap on the bottom nav's active (theme-colored) pill: a white band with
 * little drips along the top edge, clipped to the pill's rounded shape so it
 * follows the curve at both ends. Rendered INSIDE the shared-layout pill, so it
 * slides with the selection. Pure CSS tile (`.festive-pill-snow`), no motion.
 */
export function FestivePillSnow() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <span aria-hidden className="festive-fade pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <span className="festive-pill-snow absolute inset-x-0 top-0 h-[12px]" />
    </span>
  );
}
