"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/**
 * A light, slow snowfall clipped to its (overflow-hidden, relative) parent —
 * the festive budget card. Six small round flakes (no star shapes: those read
 * as asterisks over text), CSS transforms only. Hidden under reduced motion.
 * Fixed table, not Math.random: deterministic markup.
 */
const FLAKES = [
  { left: 9, size: 3, dur: 12, delay: 0, opacity: 0.7 },
  { left: 26, size: 2, dur: 10, delay: 6, opacity: 0.55 },
  { left: 43, size: 3, dur: 14, delay: 3, opacity: 0.65 },
  { left: 58, size: 2, dur: 11, delay: 8, opacity: 0.5 },
  { left: 71, size: 3, dur: 13, delay: 1.5, opacity: 0.6 },
  { left: 88, size: 2, dur: 12.5, delay: 5, opacity: 0.55 },
];

export function Snowfall() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div aria-hidden className="festive-snowfall festive-fade pointer-events-none absolute inset-0">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="festive-snow absolute -top-2"
          style={{
            left: `${f.left}%`,
            opacity: f.opacity,
            // Negative delay: flakes are already mid-fall on first paint.
            animationDuration: `${f.dur}s`,
            animationDelay: `-${f.delay}s`,
          }}
        >
          <span
            className="festive-drift block rounded-full bg-white"
            style={{ width: f.size, height: f.size, animationDuration: `${3 + (i % 3)}s` }}
          />
        </span>
      ))}
    </div>
  );
}
