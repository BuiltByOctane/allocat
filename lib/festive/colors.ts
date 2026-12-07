import type { CSSProperties } from "react";

/** Festive gold — the active navigation item (and the app accent, via globals.css). */
export const FESTIVE_GOLD = "#e2b84c";
/** Deep emerald — festive card / dock surface and the ink on gold. */
export const FESTIVE_EMERALD = "#0b3a22";
/** Cream ink used on the emerald surfaces. */
export const FESTIVE_INK = "#fbf3df";

/** Active nav item: gold pill, emerald icon/label. */
export const FESTIVE_NAV_BG = FESTIVE_GOLD;
export const FESTIVE_NAV_FG = FESTIVE_EMERALD;

/**
 * Deep-emerald dock (same green as the festive budget card), as overrides of
 * the glass-dock / nav tokens. Slightly translucent so it keeps its frosted
 * glass feel over the page.
 */
export const FESTIVE_DOCK_VARS = {
  "--dock": "rgba(9, 48, 28, 0.96)",
  "--dock-border": "rgba(255, 255, 255, 0.14)",
  "--dock-highlight": "rgba(255, 255, 255, 0.18)",
  "--nav-circle": "rgba(255, 255, 255, 0.09)",
  "--nav-circle-foreground": FESTIVE_INK,
  "--navpill": FESTIVE_NAV_BG,
  "--navpill-foreground": FESTIVE_NAV_FG,
} as CSSProperties;
