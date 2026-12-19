"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { navItems, hrefForPath } from "@/lib/nav/navItems";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "@/components/brand/Brand";

// Horizontal drift (px) before a press turns into a scrub-slide across tabs.
// Requires horizontal dominance so a vertical drag near the bar isn't hijacked.
const ENGAGE_PX = 7;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * v2 floating glass tab bar (allocat-design styles.css `.tab-bar`): Home,
 * Budget, raised AlloCat AI button, Wealth, Profile. Active tab shows by colour
 * (bold glyph); slide a finger along the bar to scrub between tabs.
 *
 * Like the design, it shows only on the five tab screens themselves (inner
 * pages such as an item, an asset or Activity have a back button instead), and
 * the AI chat hides it once a conversation is open (app/kit/screens/chat.css).
 */
export default function BottomNav() {
  const pathname = usePathname();
  const haptic = useHaptic();
  const router = useRouter();
  const reduce = useReducedMotion();

  // Optimistic active tab: flips on tap, before the route commits.
  const [active, setActive] = useState(() => hrefForPath(pathname));
  const navRef = useRef<HTMLElement | null>(null);
  const pointerId = useRef<number | null>(null);
  const startX = useRef(0);
  const startY = useRef(0);
  const scrubbing = useRef(false);
  const justScrubbed = useRef(false);
  const activeIdx = useRef(0);

  useEffect(() => {
    setActive(hrefForPath(pathname));
  }, [pathname]);

  useEffect(() => {
    navItems.forEach((item) => router.prefetch(item.href));
  }, [router]);

  const zoneFor = (clientX: number) => {
    const nav = navRef.current;
    if (!nav) return activeIdx.current;
    const r = nav.getBoundingClientRect();
    return clamp(Math.floor(((clientX - r.left) / r.width) * navItems.length), 0, navItems.length - 1);
  };

  const selectIdx = (idx: number) => {
    if (idx === activeIdx.current) return;
    activeIdx.current = idx;
    const href = navItems[idx].href;
    setActive(href);
    if (hrefForPath(pathname) !== href) router.push(href);
    haptic.selectionChanged();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (reduce) return;
    justScrubbed.current = false;
    pointerId.current = e.pointerId;
    startX.current = e.clientX;
    startY.current = e.clientY;
    activeIdx.current = Math.max(0, navItems.findIndex((i) => i.href === active));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (reduce || pointerId.current == null) return;
    if (!scrubbing.current) {
      const dx = e.clientX - startX.current;
      const dy = e.clientY - startY.current;
      if (Math.abs(dx) <= ENGAGE_PX || Math.abs(dx) <= Math.abs(dy)) return;
      scrubbing.current = true;
      try {
        navRef.current?.setPointerCapture(pointerId.current);
      } catch {
        // capture is best-effort
      }
      haptic.selectionStart();
    }
    selectIdx(zoneFor(e.clientX));
  };

  const endGesture = () => {
    if (scrubbing.current) {
      scrubbing.current = false;
      justScrubbed.current = true; // swallow the click that follows a scrub
      haptic.selectionEnd();
      try {
        if (pointerId.current != null) navRef.current?.releasePointerCapture(pointerId.current);
      } catch {
        // ignore
      }
    }
    pointerId.current = null;
  };

  const onTabRoot = navItems.some((item) => item.href === pathname);
  if (!onTabRoot) return null;

  return (
    <nav
      ref={navRef}
      className="tab-bar"
      aria-label="Main"
      data-bottom-dock
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      style={{ touchAction: "none" }}
    >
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
              if (justScrubbed.current) {
                e.preventDefault();
                return;
              }
              setActive(item.href);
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
