"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/**
 * A string of fairy lights draped along the top edge of the bottom nav.
 * Decorative only: pointer-events none, aria-hidden. The wire is a scaled SVG
 * (non-scaling stroke) and each bulb is an HTML dot placed exactly on the
 * wire's quadratic curve, so bulbs never stretch with the nav's width.
 */

const SCALLOPS = 3;
const SAG = 6; // px: lowest point of each scallop below the anchors
const COLORS = ["#ef4444", "#fbbf24", "#22c55e"];
const STOPS = [0.25, 0.5, 0.75];

// Quadratic with endpoints at y=0 and control at y=2·SAG → y(t) = 4·SAG·t(1−t).
const BULBS = Array.from({ length: SCALLOPS }, (_, s) =>
  STOPS.map((t) => ({ x: ((s + t) / SCALLOPS) * 100, y: 4 * SAG * t * (1 - t) })),
).flat();

const WIRE = Array.from({ length: SCALLOPS }, (_, s) => {
  const x0 = (s / SCALLOPS) * 100;
  const x1 = ((s + 1) / SCALLOPS) * 100;
  return `${s === 0 ? `M${x0} 0 ` : ""}Q${(x0 + x1) / 2} ${2 * SAG} ${x1} 0`;
}).join(" ");

export function FestiveLights() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div
      aria-hidden
      className="festive-fade pointer-events-none absolute inset-x-5 -top-[5px] z-20"
      style={{ height: SAG + 10 }}
    >
      <svg
        className="absolute inset-x-0 top-0 w-full text-foreground/35"
        height={SAG + 1}
        viewBox={`0 -0.5 100 ${SAG + 1}`}
        preserveAspectRatio="none"
      >
        <path d={WIRE} fill="none" stroke="currentColor" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      {BULBS.map((b, i) => {
        const color = COLORS[i % COLORS.length];
        return (
          <span
            key={i}
            className="absolute flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${b.x}%`, top: b.y - 0.5 }}
          >
            <span className="h-[2px] w-[3px] rounded-[1px] bg-foreground/45" />
            <span
              className="festive-twinkle h-[7px] w-[5px] rounded-full"
              style={{
                background: color,
                boxShadow: `0 0 5px 1px ${color}`,
                animationDelay: `${(i * 0.53) % 2.4}s`,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}
