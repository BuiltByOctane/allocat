"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { BrandLockup } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";
import { isInAppVisit } from "@/lib/doc/inApp";

const MARKETING_URL = "https://grow.allocat.xyz";

function readInApp(): boolean {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isInAppVisit({
    initialUrl: nav?.name,
    currentPath: window.location.pathname,
    referrer: document.referrer,
    origin: window.location.origin,
    native: Capacitor.isNativePlatform(),
    standalone,
  });
}

const noopSubscribe = () => () => {};

/**
 * Header for the public document pages (legal, guides): the AlloCat lockup,
 * linking to the marketing site for visitors from outside, or a Back button
 * when the page was opened from inside the app.
 */
export function DocHeader({ backHref = "/profile" }: { backHref?: string }) {
  const router = useRouter();
  // Server snapshot = outside visitor, so SSR markup is the public header.
  const inApp = useSyncExternalStore(noopSubscribe, readInApp, () => false);

  const onBack = () => {
    if (window.history.length > 1) router.back();
    else router.push(backHref);
  };

  return (
    <header className="nav doc-top">
      {inApp ? (
        <>
          <button type="button" className="nav-back" onClick={onBack}>
            <Icon name="solar:alt-arrow-left-linear" />
            <span>Back</span>
          </button>
          <span className="nav-spacer" />
          <span className="doc-brand" aria-hidden="true">
            <BrandLockup title="" />
          </span>
        </>
      ) : (
        <a className="doc-brand" href={MARKETING_URL} aria-label="AlloCat home">
          <BrandLockup title="" />
        </a>
      )}
    </header>
  );
}

export default DocHeader;
