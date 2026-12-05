/**
 * Gold line-art tree for the festive budget card: a string of lights zig-zags
 * down from a star, widening into a tree. Bulbs twinkle (CSS, reduced-motion
 * aware via `.festive-twinkle`). Geometry is computed once at module load.
 */

const ROWS: Array<[y: number, halfWidth: number]> = [
  [22, 6],
  [32, 11],
  [43, 16],
  [55, 21],
  [68, 27],
  [82, 33],
];
const TOP = { x: 40, y: 15 };
const SAG = 3.5;
const BULB_COLORS = ["#ff6b6b", "#f5c542", "#fff3d6"];

type Pt = { x: number; y: number };
const points: Pt[] = [TOP, ...ROWS.map(([y, w], i) => ({ x: 40 + (i % 2 === 0 ? -w : w), y }))];

const segments = points.slice(1).map((b, i) => {
  const a = points[i];
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + SAG };
  return { a, b, c };
});

const WIRE = `M${TOP.x} ${TOP.y} ` + segments.map(({ b, c }) => `Q${c.x} ${c.y} ${b.x} ${b.y}`).join(" ");

const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y,
});

// Bulbs: more per segment as the rows get wider.
const BULBS = segments.flatMap(({ a, b, c }, i) => {
  const n = i < 2 ? 1 : i < 4 ? 2 : 3;
  return Array.from({ length: n }, (_, k) => quad(a, c, b, (k + 1) / (n + 1)));
});

function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
}

export function FestiveTree({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 80 96" className={`pointer-events-none ${className}`}>
      <path d={WIRE} fill="none" stroke="#e9c46a" strokeWidth={1.3} strokeLinecap="round" opacity={0.9} />
      {/* trunk */}
      <path d="M38 87V94M42 87V94" stroke="#e9c46a" strokeWidth={1.3} strokeLinecap="round" opacity={0.8} />
      {BULBS.map((p, i) => (
        <circle
          key={i}
          className="festive-twinkle"
          cx={p.x.toFixed(2)}
          cy={p.y.toFixed(2)}
          r={1.9}
          fill={BULB_COLORS[i % BULB_COLORS.length]}
          style={{
            transformBox: "fill-box",
            transformOrigin: "center",
            animationDelay: `${(i * 0.41) % 2.4}s`,
          }}
        />
      ))}
      <path
        className="festive-glint"
        d={starPath(TOP.x, TOP.y - 4, 6)}
        fill="#f5c542"
        style={{ filter: "drop-shadow(0 0 3px rgba(245,197,66,0.7))" }}
      />
    </svg>
  );
}
