import type { CSSProperties } from "react";

/** Festive gold — the app accent while festive (see globals.css). */
export const FESTIVE_GOLD = "#e2b84c";
/** Cream ink used on the emerald surfaces. */
export const FESTIVE_INK = "#fbf3df";

/** Christmas red — the active navigation item (white icon/label). */
export const FESTIVE_RED = "#d6312f";

/** Active nav item: red pill, white icon/label. */
export const FESTIVE_NAV_BG = FESTIVE_RED;
export const FESTIVE_NAV_FG = "#ffffff";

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
