"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { measureTextZoom } from "@/lib/wrapped/text-zoom";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** This device's text zoom, measured once per page load (1 on SSR and most devices). */
let cachedZoom: number | null = null;
export function useTextZoom(): number {
  const [zoom, setZoom] = useState(1);
  useIsoLayoutEffect(() => {
    if (cachedZoom === null) cachedZoom = measureTextZoom();
    setZoom(cachedZoom);
  }, []);
  return zoom;
}

/**
 * Lays its children out on a fixed design canvas (`width` × `height`) and
 * scales the whole canvas uniformly to fit the parent, so a design made for
 * one phone keeps its proportions on every screen — nothing can overlap or
 * spill. Also exposes `--tz` (1 / text zoom) so font sizes written as
 * `calc(Npx * var(--tz, 1))` cancel Android's system font scaling.
 *
 * `fit="contain"` fits both dimensions (slides, poster); `fit="width"` fills
 * the width (banner, whose height follows its aspect ratio).
 */
export function FitCanvas({
  width,
  height,
  fit = "contain",
  align = "center",
  className,
  style,
  children,
}: {
  width: number;
  height: number;
  fit?: "contain" | "width";
  align?: "center" | "top";
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const zoom = useTextZoom();

  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const s = fit === "width" ? r.width / width : Math.min(r.width / width, r.height / height);
      setScale(s > 0 ? s : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height, fit]);

  return (
    <div
      ref={box}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        display: "flex",
        justifyContent: "center",
        alignItems: align === "top" ? "flex-start" : "center",
        ...(fit === "width" ? { aspectRatio: `${width} / ${height}` } : {}),
        ...style,
        ["--tz" as string]: String(1 / zoom),
      }}
    >
      <div style={{ width: width * scale, height: height * scale, flex: "none", position: "relative", visibility: scale ? "visible" : "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width,
            height,
            transform: `scale(${scale || 1})`,
            transformOrigin: "top left",
            WebkitTextSizeAdjust: "100%",
            textSizeAdjust: "100%",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** A font size that cancels device text zoom inside a FitCanvas. */
export const fz = (px: number) => `calc(${px}px * var(--tz, 1))`;
