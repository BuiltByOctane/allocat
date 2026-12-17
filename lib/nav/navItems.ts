import type { SolarIconName } from "@/components/ui/Icon";

export type NavItem = {
  label: string;
  href: string;
  /** Linear glyph (inactive) and bold glyph (active), per KIT.md. */
  icon: SolarIconName;
  iconActive: SolarIconName;
  /** The raised centre AI button. */
  raised?: boolean;
};

// The 5 primary tabs, in order (allocat-design v2 tab bar). Shared by the bottom
// tab bar (BottomNav), the desktop sidebar (SidebarNav) and the native swipe
// pager (TabPager) so tab order + active-tab resolution stay in one place.
export const navItems: NavItem[] = [
  { label: "Home", href: "/dashboard", icon: "solar:home-2-linear", iconActive: "solar:home-2-bold" },
  { label: "Budget", href: "/budget", icon: "solar:wallet-linear", iconActive: "solar:wallet-bold" },
  { label: "AlloCat AI", href: "/chat", icon: "solar:chat-round-dots-linear", iconActive: "solar:chat-round-dots-bold", raised: true },
  { label: "Wealth", href: "/wealth", icon: "solar:graph-linear", iconActive: "solar:graph-bold" },
  { label: "Profile", href: "/profile", icon: "solar:user-rounded-linear", iconActive: "solar:user-rounded-bold" },
];

/** Tabs the native swipe pager moves between. The AI chat owns its own full
 *  screen (composer pinned to the bottom), so it is reached by tap only. */
export const PAGER_TABS: NavItem[] = navItems.filter((item) => !item.raised);

// Secondary routes that don't have their own tab but are reached *through*
// Profile. Keep the Profile tab active on these so the bar doesn't jump to
// Home. Profile sub-routes (/profile/*) are handled by the startsWith pass.
export const PROFILE_OWNED = [
  "/activity",
  "/sms",
  "/transactions",
  "/reports",
  "/notifications",
  "/support",
  "/whats-new",
];

// Old top-level routes folded into the Wealth tab (they redirect there).
export const WEALTH_OWNED = ["/net-worth", "/debt", "/goals"];

const owns = (routes: string[], pathname: string) =>
  routes.some((r) => pathname === r || pathname.startsWith(`${r}/`));

export function hrefForPath(pathname: string): string {
  const match = navItems.find(
    (item) => pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`)),
  );
  if (match) return match.href;
  if (owns(WEALTH_OWNED, pathname)) return "/wealth";
  if (owns(PROFILE_OWNED, pathname)) return "/profile";
  return "/dashboard";
}
