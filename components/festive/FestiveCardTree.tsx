/**
 * Velvet tree photo for the festive budget card (public/festive/tree.webp,
 * cropped star → mid-tree). Sits behind the card's content at -z-10, so the
 * card must be `isolate`. The source's left edge is a hard crop, so it's
 * faded out with a mask; the bottom bleeds off the card (overflow-hidden).
 */
export function FestiveCardTree({ top = 40 }: { top?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/festive/tree.webp"
      alt=""
      aria-hidden
      draggable={false}
      className="festive-fade pointer-events-none absolute -right-2 -z-10 h-[300px] w-auto max-w-none select-none"
      style={{
        top,
        filter: "brightness(1.12) saturate(1.1) drop-shadow(0 6px 14px rgba(0,0,0,0.35))",
        WebkitMaskImage: "linear-gradient(to right, transparent 0%, #000 38%)",
        maskImage: "linear-gradient(to right, transparent 0%, #000 38%)",
      }}
    />
  );
}
