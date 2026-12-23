"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { BrandMark } from "@/components/brand/Brand";

const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.octane.allocat";

/**
 * Hard gate for AlloCat on the **web** when running in an **Android browser**.
 *
 * The native Android app is a Capacitor wrapper of this same web app, so we must
 * NOT gate when running inside it - `Capacitor.isNativePlatform()` guards that.
 * iOS users (PWA) and desktop are never gated; only Android browsers see this.
 */
export function AndroidWebGate() {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return; // inside the native app - allow
    const isAndroid = /android/i.test(navigator.userAgent);
    // User agent is client-only; read once after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isAndroid) setBlocked(true);
  }, []);

  if (!blocked) return null;

  return (
    <div className="gate" role="alertdialog" aria-modal="true" aria-labelledby="android-gate-title">
      <div className="gate-inner">
        <span className="gate-art" aria-hidden>
          <BrandMark className="brand-mark" title="" />
        </span>
        <h1 id="android-gate-title" className="gate-title">
          AlloCat works best in the app
        </h1>
        <p className="gate-text">
          On Android, AlloCat runs as a dedicated app - faster, offline-ready, with
          SMS auto-tracking and notifications. Install it from the Play Store to
          continue.
        </p>

        <div className="btn-stack">
          <a href={PLAY_STORE_URL} className="btn btn--primary">
            <PlayIcon className="ic" />
            Get it on Google Play
          </a>
        </div>

        <p className="gate-foot">On iPhone or desktop? AlloCat runs right here in your browser.</p>
      </div>
    </div>
  );
}

/** Google Play badge-style mark. */
function PlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} fill="currentColor" aria-hidden>
      <path d="M325.3 234.3 104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l220.7-221.3 60.1 60.1L104.6 499z" />
    </svg>
  );
}
