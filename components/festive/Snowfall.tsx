"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/**
 * A light, slow snowfall clipped to its (overflow-hidden, relative) parent —
 * the dashboard budget card. Nine flakes, CSS transforms only, so it's cheap
 * on low-end Android WebViews. Hidden entirely under prefers-reduced-motion.
 *
 * Fixed tables, not Math.random: deterministic markup, no purity-lint noise.
 */

type Flake = { left: number; size: number; dur: number; delay: number; opacity: number; star?: boolean };

const FLAKES: Flake[] = [
  { left: 6, size: 4, dur: 11, delay: 0, opacity: 0.95 },
  { left: 17, size: 9, dur: 14, delay: 4, opacity: 0.95, star: true },
  { left: 29, size: 3, dur: 9.5, delay: 7, opacity: 0.85 },
  { left: 41, size: 4, dur: 12.5, delay: 2, opacity: 0.9 },
  { left: 54, size: 10, dur: 16, delay: 9, opacity: 0.95, star: true },
  { left: 63, size: 3, dur: 10, delay: 5, opacity: 0.85 },
  { left: 74, size: 4, dur: 13, delay: 1, opacity: 0.9 },
  { left: 85, size: 8, dur: 15, delay: 6.5, opacity: 0.95, star: true },
  { left: 94, size: 3, dur: 11.5, delay: 3, opacity: 0.85 },
];

function Star({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="-6 -6 12 12" className="block">
      <g stroke="#fff" strokeWidth={1.6} strokeLinecap="round">
        <path d="M0 -5V5" />
        <path d="M-4.33 -2.5L4.33 2.5" />
        <path d="M-4.33 2.5L4.33 -2.5" />
      </g>
    </svg>
  );
}

export function Snowfall() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div aria-hidden className="festive-snowfall festive-fade pointer-events-none absolute inset-0">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="festive-snow absolute -top-3"
          style={{
            left: `${f.left}%`,
            opacity: f.opacity,
            // Negative delay: flakes are already mid-fall on first paint.
            animationDuration: `${f.dur}s`,
            animationDelay: `-${f.delay}s`,
          }}
        >
          <span
            className="festive-drift block"
            style={{ animationDuration: `${3 + (i % 3)}s`, filter: "drop-shadow(0 0 1.5px rgba(0,0,0,0.3))" }}
          >
            {f.star ? (
              <Star size={f.size} />
            ) : (
              <span className="block rounded-full bg-white" style={{ width: f.size, height: f.size }} />
            )}
          </span>
        </span>
      ))}
    </div>
  );
}
