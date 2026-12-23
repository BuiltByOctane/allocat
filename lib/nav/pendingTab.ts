import { useSyncExternalStore } from "react";

/**
 * The tab the user just tapped, before the router has committed its URL.
 *
 * A tab tap must paint the new screen at once. The route change behind it is a
 * low-priority transition that may wait on a network round trip, so the nav
 * bars publish the tapped tab here and TabHost shows it straight away; the URL
 * catches up in the background and TabHost then clears the value.
 */
let pending: string | null = null;
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function setPendingTab(href: string | null) {
  if (pending === href) return;
  pending = href;
  listeners.forEach((cb) => cb());
}

export function usePendingTab(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => pending,
    () => null,
  );
}

/**
 * Call from a tab link's onClick. Ignores clicks the browser handles itself
 * (new tab, new window, middle button). Tapping the tab the URL is already on
 * cancels a pending switch.
 */
export function announceTabTap(
  e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; button: number },
  href: string,
  pathname: string,
) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  setPendingTab(href === pathname ? null : href);
}
