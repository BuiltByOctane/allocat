/**
 * Public document pages (legal, guides) are reached both from the marketing
 * site / store listing and from inside the app (Profile, SMS setup). Inside
 * the app their header shows Back; outside it links to the marketing site.
 */
export interface VisitSignals {
  /** URL of the document that was loaded (performance navigation entry), if known. */
  initialUrl?: string | null;
  /** location.pathname now. */
  currentPath: string;
  /** document.referrer. */
  referrer?: string | null;
  /** location.origin. */
  origin: string;
  /** Running in the Capacitor shell. */
  native?: boolean;
  /** Installed PWA (display-mode: standalone / navigator.standalone). */
  standalone?: boolean;
}

/** True when this page was opened from within AlloCat rather than from outside. */
export function isInAppVisit(s: VisitSignals): boolean {
  if (s.native || s.standalone) return true;
  // The page was reached by a client-side navigation: the loaded document is another route.
  if (s.initialUrl) {
    try {
      if (new URL(s.initialUrl, s.origin).pathname !== s.currentPath) return true;
    } catch {
      /* ignore malformed entries */
    }
  }
  if (s.referrer) {
    try {
      return new URL(s.referrer).origin === s.origin;
    } catch {
      return false;
    }
  }
  return false;
}
