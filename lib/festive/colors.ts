import type { CSSProperties } from "react";

/** Christmas red + white for the active navigation item while decorations are on. */
export const FESTIVE_NAV_BG = "#d6312f";
export const FESTIVE_NAV_FG = "#ffffff";

/** Cream ink used on the pine-green surfaces (budget card, dock). */
export const FESTIVE_INK = "#fbf3df";

/**
 * Deep emerald dock (same green as the festive budget card), as overrides of the
 * glass-dock / nav tokens. Slightly translucent so the dock keeps its frosted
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
