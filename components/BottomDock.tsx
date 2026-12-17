"use client";

import BottomNav from "@/components/BottomNav";

/**
 * Mobile bottom chrome: the v2 floating tab bar. (The old route-aware "+"
 * quick-action button is gone — logging now lives in the Home quick-log card,
 * per allocat-design/docs/superpowers/specs/2026-12-10-home-redesign-design.md.)
 * Hidden on md+ by app/kit/shell.css, where SidebarNav takes over.
 */
export default function BottomDock() {
  return <BottomNav />;
}
