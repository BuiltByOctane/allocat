"use client";

import Link from "next/link";
import { useSyncExternalStore, type MouseEvent } from "react";
import { ChevronRight, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useWrappedEntryVisible } from "@/lib/hooks/useWrapped";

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

/**
 * Dashboard entry to Wrapped. Shown while the `wrapped_open` flag is on and
 * the date is inside Dec 15 – Jan 15; dismissible per device. The dismissed
 * flag is a useSyncExternalStore read (server snapshot = dismissed), so SSR
 * and hydration render the same thing: nothing.
 */
export function WrappedCard() {
  const visible = useWrappedEntryVisible();
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => true);

  if (!visible || dismissed) return null;

  const dismiss = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* storage unavailable: hide for this render only */
    }
    window.dispatchEvent(new Event(DISMISS_EVENT));
  };

  return (
    <Link href="/wrapped" className="block active:scale-[0.99] transition-transform">
      <Card compact className="relative overflow-hidden flex items-center gap-3 border border-accent/60">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-accent/10" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/wrapped/3d/gift.png" alt="" className="relative size-11 shrink-0 -my-1" />
        <div className="relative flex-1 min-w-0">
          <div className="t-label text-muted-foreground">AlloCat Wrapped</div>
          <div className="mt-0.5 text-[14px] font-bold text-foreground">Your 2026, wrapped</div>
          <div className="text-[11px] font-medium text-muted-foreground">Open your year-end letter</div>
        </div>
        <ChevronRight size={16} strokeWidth={2} className="relative text-muted-foreground" />
        <button
          type="button"
          aria-label="Dismiss"
          onClick={dismiss}
          className="relative -mr-1 flex size-8 items-center justify-center rounded-full text-muted-foreground"
        >
          <X size={15} />
        </button>
      </Card>
    </Link>
  );
}
