"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { navItems, hrefForPath, isTabRoot } from "@/lib/nav/navItems";
import { announceTabTap, usePendingTab } from "@/lib/nav/pendingTab";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "@/components/brand/Brand";

/**
 * v2 floating glass tab bar (allocat-design styles.css `.tab-bar`): Home,
 * Budget, raised AlloCat AI button, Wealth, Profile. Active tab shows by colour
 * (bold glyph). Tap only: a tap announces the tab (`pendingTab`) so TabHost
 * paints it at once, before the route commits.
 *
 * Like the design, it shows only on the five tab screens themselves (inner
 * pages such as an item, an asset or SMS have a back button instead), and
 * the AI chat hides it once a conversation is open (app/kit/screens/chat.css).
 */
export default function BottomNav() {
  const pathname = usePathname();
  const haptic = useHaptic();
  const router = useRouter();
  const pending = usePendingTab();
  const active = pending ?? hrefForPath(pathname);

  useEffect(() => {
    navItems.forEach((item) => router.prefetch(item.href));
  }, [router]);

  if (!pending && !isTabRoot(pathname)) return null;

  return (
    <nav className="tab-bar" aria-label="Main" data-bottom-dock>
      {navItems.map((item) => {
        const isActive = active === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={isActive ? "page" : undefined}
            className={`tab${item.raised ? " tab--ai" : ""}${isActive ? " is-active" : ""}`}
            draggable={false}
            onClick={(e) => {
              announceTabTap(e, item.href, pathname);
              haptic.light();
            }}
          >
            {item.raised ? (
              <span className="tab-ai-button">
                <BrandMark className="tab-mark" title="" />
              </span>
            ) : (
              <>
                <Icon name={item.iconActive} className="tab-icon tab-icon--on" />
                <Icon name={item.icon} className="tab-icon tab-icon--off" />
                <span className="tab-label">{item.label}</span>
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
