"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { navItems, hrefForPath } from "@/lib/nav/navItems";
import { announceTabTap, usePendingTab } from "@/lib/nav/pendingTab";
import { Icon } from "@/components/ui/Icon";
import { BrandLockup } from "@/components/brand/Brand";

const HINT_KEY = "mobile-hint-dismissed";
const HINT_EVENT = "allocat-mobile-hint";
const readHintVisible = () => !localStorage.getItem(HINT_KEY);
const subscribeHint = (cb: () => void) => {
  window.addEventListener(HINT_EVENT, cb);
  return () => window.removeEventListener(HINT_EVENT, cb);
};

/** Desktop (md+) navigation: a glass sidebar in the v2 kit style. */
export default function SidebarNav() {
  const pathname = usePathname();
  const activeHref = usePendingTab() ?? hrefForPath(pathname);
  const haptic = useHaptic();
  const router = useRouter();
  const showMobileHint = useSyncExternalStore(subscribeHint, readHintVisible, () => false);

  useEffect(() => {
    navItems.forEach((item) => router.prefetch(item.href));
  }, [router]);

  const dismissHint = () => {
    localStorage.setItem(HINT_KEY, "1");
    window.dispatchEvent(new Event(HINT_EVENT));
  };

  return (
    <aside className="sidebar hidden md:flex">
      <Link href="/dashboard" className="sidebar-brand" aria-label="AlloCat home">
        <BrandLockup className="h-9 w-auto" title="" />
      </Link>

      <nav className="sidebar-nav" aria-label="Main">
        {navItems.map((item) => {
          const isActive = activeHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={(e) => {
                announceTabTap(e, item.href, pathname);
                haptic.light();
              }}
              aria-current={isActive ? "page" : undefined}
              className={`sidebar-link${isActive ? " is-active" : ""}`}
            >
              <Icon name={isActive ? item.iconActive : item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-foot">
        {showMobileHint && (
          <div className="card sidebar-hint">
            <Icon name="solar:smartphone-linear" className="sidebar-hint-icon" />
            <div className="min-w-0 flex-1">
              <p className="sidebar-hint-title">Better on mobile</p>
              <p className="sidebar-hint-text">AlloCat is designed for your phone.</p>
            </div>
            <button type="button" onClick={dismissHint} className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Dismiss">
              <Icon name="solar:close-linear" />
            </button>
          </div>
        )}
        <p className="sidebar-copy">AlloCat © {new Date().getFullYear()}</p>
      </div>
    </aside>
  );
}
