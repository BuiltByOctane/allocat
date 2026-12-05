"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/**
 * String lights standing on the bottom nav's top rim. The strand only spans the
 * straight part of the pill (inset by the corner radius) so it never floats
 * past the rounded ends, and the bulbs sit ABOVE the rim so they never cover a
 * nav item. Each bulb is a small crisp SVG — metal cap, pointed glass with a
 * highlight, tight glow — tilted alternately like a real strand.
 * Decorative only: pointer-events none, aria-hidden.
 */

const COUNT = 8;
const RIM = 11; // px from the strand's top to the nav rim (wire anchor line)
const SAG = 2; // px the wire dips between bulbs
const COLORS = ["#ff4d4f", "#ffc53d", "#2fd36f", "#4aa8ff"];

const xs = Array.from({ length: COUNT }, (_, i) => ((i + 0.5) / COUNT) * 100);

// Wire: from the left end, dipping between each bulb, to the right end.
const WIRE = [0, ...xs, 100]
  .map((x, i, arr) => {
    if (i === 0) return `M0 ${RIM}`;
    const px = arr[i - 1];
    return `Q${(px + x) / 2} ${RIM + 2 * SAG} ${x} ${RIM}`;
  })
  .join(" ");

function Bulb({ color, delay }: { color: string; delay: number }) {
  return (
    <svg width={10} height={15} viewBox="0 0 10 15" className="block overflow-visible">
      <g
        className="festive-bulb"
        style={{ animationDelay: `${delay}s`, filter: `drop-shadow(0 0 2.5px ${color})` }}
      >
        <path d="M5 0.8 C8.2 3.4 8.7 7.3 7.3 9.8 L2.7 9.8 C1.3 7.3 1.8 3.4 5 0.8 Z" fill={color} />
        <ellipse cx={3.9} cy={5.4} rx={0.8} ry={1.9} fill="#fff" opacity={0.6} />
      </g>
      <rect x={2.5} y={9.5} width={5} height={3.8} rx={0.9} fill="#8d9199" />
      <rect x={2.5} y={11.1} width={5} height={0.7} fill="#5f636b" />
    </svg>
  );
}

export function FestiveLights() {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <div
      aria-hidden
      className="festive-fade pointer-events-none absolute inset-x-[30px] z-20"
      style={{ top: -RIM + 2, height: RIM + 2 * SAG + 1 }}
    >
      <svg
        className="absolute inset-0 h-full w-full text-foreground/30"
        viewBox={`0 0 100 ${RIM + 2 * SAG + 1}`}
        preserveAspectRatio="none"
      >
        <path d={WIRE} fill="none" stroke="currentColor" strokeWidth={1.1} vectorEffect="non-scaling-stroke" />
      </svg>
      {xs.map((x, i) => (
        <span
          key={i}
          className="absolute"
          style={{
            left: `${x}%`,
            top: RIM + 1.5,
            transform: `translate(-50%, -100%) rotate(${i % 2 === 0 ? -13 : 11}deg)`,
            transformOrigin: "50% 100%",
          }}
        >
          <Bulb color={COLORS[i % COLORS.length]} delay={(i * 0.47) % 2.6} />
        </span>
      ))}
    </div>
  );
}
