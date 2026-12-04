"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { useProfile } from "@/lib/hooks/useProfile";
import { useWrappedEntryVisible } from "@/lib/hooks/useWrapped";
import { getCurrencyDef } from "@/lib/currency/catalog";

const DISMISS_KEY = "allocat-wrapped-2026-dismissed";
const DISMISS_EVENT = "allocat:wrapped-dismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(DISMISS_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(DISMISS_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function dismissWrappedBanner(): void {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* storage unavailable: hidden until the next render */
  }
  window.dispatchEvent(new Event(DISMISS_EVENT));
}

// The art (and Wrapped's fonts) load only when the banner is actually shown.
const BannerArt = dynamic(() => import("./WrappedBannerArt"), { ssr: false });

/**
 * Large picture banner at the bottom of the dashboard, leading to /wrapped.
 * Shown while `wrapped_open` is on and the date is Dec 15 – Jan 15;
 * dismissible per device. Server snapshot = dismissed, so SSR and hydration
 * both render nothing.
 */
export function WrappedBanner() {
  const visible = useWrappedEntryVisible();
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => true);
  const { data: profile } = useProfile();
  if (!visible || dismissed) return null;
  return <BannerArt onDismiss={dismissWrappedBanner} symbol={getCurrencyDef(profile?.currency).symbol} />;
}
