/**
 * Android WebViews (the Capacitor app) scale every font by the system "Font
 * size" setting (WebSettings.textZoom) without scaling boxes, so absolutely
 * positioned designs overlap. Wrapped measures that factor and divides it back
 * out (`--tz` = 1 / factor) on its own font sizes.
 *
 * Measurement: the same string's width in the DOM (subject to text zoom)
 * against <canvas> measureText (never zoomed).
 */
export function textZoomFactor(domWidth: number, canvasWidth: number): number {
  if (!Number.isFinite(domWidth) || !Number.isFinite(canvasWidth) || domWidth <= 0 || canvasWidth <= 0) return 1;
  const raw = domWidth / canvasWidth;
  const rounded = Math.round(raw * 20) / 20; // 5% steps; absorbs sub-pixel noise
  return Math.min(2, Math.max(1, rounded));
}

const PROBE = "MMMMMMMMMM";
const FONT = "100px monospace";

/** Browser-only: measure this device's text zoom (1 everywhere but scaled WebViews). */
export function measureTextZoom(): number {
  if (typeof document === "undefined") return 1;
  try {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return 1;
    ctx.font = FONT;
    const canvasWidth = ctx.measureText(PROBE).width;
    const span = document.createElement("span");
    span.textContent = PROBE;
    span.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${FONT};left:-9999px;top:0`;
    document.body.appendChild(span);
    const domWidth = span.getBoundingClientRect().width;
    span.remove();
    return textZoomFactor(domWidth, canvasWidth);
  } catch {
    return 1;
  }
}
