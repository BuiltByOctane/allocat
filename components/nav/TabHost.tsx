"use client";

import { Activity, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isTabRoot } from "@/lib/nav/navItems";
import { setPendingTab, usePendingTab } from "@/lib/nav/pendingTab";
import DashboardScreen from "@/app/(app)/dashboard/page";
import BudgetScreen from "@/app/(app)/budget/page";
import WealthScreen from "@/app/(app)/wealth/page";
import ProfileScreen from "@/components/profile/ProfilePage";
import ChatScreen from "@/components/ai/ChatScreen";

// Tabs that stay mounted (hidden) once shown, so coming back is instant.
const KEEP_ALIVE = [
  { href: "/dashboard", Screen: DashboardScreen },
  { href: "/budget", Screen: BudgetScreen },
  { href: "/wealth", Screen: WealthScreen },
  { href: "/profile", Screen: ProfileScreen },
];

// The AI tab is mounted only while it is the active tab: an open conversation
// hides the tab bar through `html:has(.chat-screen)` (app/kit/screens/chat.css),
// which a hidden-but-mounted chat would trigger on every other tab.
const CHAT = "/chat";

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Owns the five tab screens so a tab tap never waits for the router.
 *
 * On a tab root it renders the screen itself (the route's own `children` would
 * be the same page and is dropped), picking the tab from the tap the nav bars
 * announce (`pendingTab`) before the URL has changed. The four data tabs are
 * warmed one at a time when the browser is idle and then kept mounted inside a
 * hidden `<Activity>`, so switching costs no mount and no network. Their data
 * is already in the React Query cache (offline-first prefetch).
 *
 * Every other route (item, asset, SMS...) renders `children` as usual.
 */
export function TabHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const pending = usePendingTab();
  const active = pending ?? (isTabRoot(pathname) ? pathname : null);

  // The URL caught up (or went somewhere else): the tap is no longer pending.
  useEffect(() => {
    setPendingTab(null);
  }, [pathname]);

  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());

  // Remember a shown tab (state adjusted during render, no extra effect pass).
  if (active && active !== CHAT && !seen.has(active)) {
    setSeen(new Set(seen).add(active));
  }

  // Warm the remaining tabs after first paint, one per idle slot so launch and
  // the first interaction stay cheap.
  useEffect(() => {
    const next = KEEP_ALIVE.find((tab) => !seen.has(tab.href) && tab.href !== active);
    if (!next) return;
    const warm = () => setSeen((prev) => (prev.has(next.href) ? prev : new Set(prev).add(next.href)));
    const w = window as IdleWindow;
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warm, 400);
    return () => window.clearTimeout(id);
  }, [seen, active]);

  // A tab-to-tab switch starts at the top, like a route change did. Leaving a
  // detail page is left alone so Back keeps the browser's restored position.
  const prevActive = useRef(active);
  useLayoutEffect(() => {
    const prev = prevActive.current;
    prevActive.current = active;
    if (!prev || !active || prev === active) return;
    window.scrollTo(0, 0);
    document.querySelector("main")?.scrollTo(0, 0);
  }, [active]);

  return (
    <>
      {KEEP_ALIVE.map(({ href, Screen }) =>
        href === active || seen.has(href) ? (
          <Activity key={href} mode={href === active ? "visible" : "hidden"}>
            <Suspense fallback={null}>
              <Screen />
            </Suspense>
          </Activity>
        ) : null,
      )}
      {active === CHAT ? <ChatScreen /> : null}
      {active ? null : children}
    </>
  );
}
