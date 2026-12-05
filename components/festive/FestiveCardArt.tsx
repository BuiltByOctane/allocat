import type { CSSProperties } from "react";

/**
 * Velvet art for the festive accent cards (assets in public/festive/, cleaned
 * and cropped from the source renders):
 *   - "wreath": half wreath with a red bow, hard-cropped on its RIGHT edge —
 *     place flush right so the cut hides at the card edge.
 *   - "tree":   star → lower tiers, hard-cropped on its LEFT edge — faded out
 *     with a mask; the bottom bleeds off the card.
 *
 * Both sit at -z-10 behind the card's content, so the card must be `isolate`
 * and `overflow-hidden`. `FestiveCardShade` goes right after the art to keep
 * the figures readable.
 */
const ART = {
  wreath: { src: "/festive/wreath.webp", mask: undefined },
  tree: { src: "/festive/tree.webp", mask: "linear-gradient(to right, transparent 0%, #000 38%)" },
} as const;

export function FestiveCardArt({
  kind,
  className = "",
  style,
}: {
  kind: keyof typeof ART;
  className?: string;
  style?: CSSProperties;
}) {
  const { src, mask } = ART[kind];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      aria-hidden
      draggable={false}
      className={`festive-fade pointer-events-none absolute -z-10 w-auto max-w-none select-none ${className}`}
      style={{
        filter: "brightness(1.12) saturate(1.08) drop-shadow(0 8px 16px rgba(0,0,0,0.35))",
        ...(mask ? { WebkitMaskImage: mask, maskImage: mask } : null),
        ...style,
      }}
    />
  );
}

/** Soft shade over the art (still behind content): darker where the text sits. */
export function FestiveCardShade() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10"
      style={{
        background:
          "linear-gradient(90deg, rgba(7,32,20,0.55) 0%, rgba(7,32,20,0.22) 48%, transparent 72%), linear-gradient(to top, rgba(7,32,20,0.35) 0%, transparent 38%)",
      }}
    />
  );
}
