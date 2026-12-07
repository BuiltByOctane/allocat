import type { CSSProperties } from "react";

/** Christmas red + white for the active navigation item while decorations are on. */
export const FESTIVE_NAV_BG = "#d6312f";
export const FESTIVE_NAV_FG = "#ffffff";

/** Cream ink used on the pine-green surfaces (budget card, dock). */
export const FESTIVE_INK = "#fbf3df";

/**
 * Pine-green dock (same green as the festive budget card), as overrides of the
 * glass-dock / nav tokens. Slightly translucent so the dock keeps its frosted
 * glass feel over the page.
 */
export const FESTIVE_DOCK_VARS = {
  "--dock": "rgba(18, 67, 44, 0.94)",
  "--dock-border": "rgba(255, 255, 255, 0.14)",
  "--dock-highlight": "rgba(255, 255, 255, 0.18)",
  "--nav-circle": "rgba(255, 255, 255, 0.1)",
  "--nav-circle-foreground": FESTIVE_INK,
  "--navpill": FESTIVE_NAV_BG,
  "--navpill-foreground": FESTIVE_NAV_FG,
} as CSSProperties;
