"use client";

import Link from "next/link";
import { useEffect, type MouseEvent } from "react";
import { track } from "@/lib/analytics/client";
import { Icon } from "@/components/ui/Icon";
import { wrappedFontVars } from "./fonts";
import { FitCanvas } from "./FitCanvas";
import s from "./banner.module.css";

/**
 * Dashboard banner in Wrapped's own language over a plain dark-green photo,
 * the white AlloCat logo, serif + Archivo Black headline on a bar in the user's
 * accent colour, a handwritten "a little letter for you" note, a floating
 * cluster of gold rupee coins and a corner call to action.
 */

/** Owner-supplied rupee coin (public/wrapped/coins/SOURCE.txt), for every user. */
const COIN = "/wrapped/coins/rupee.png";

export default function WrappedBannerArt({ onDismiss }: { onDismiss: () => void }) {
  // One impression per browser session, so the count is "people who saw it".
  useEffect(() => {
    try {
      if (sessionStorage.getItem("allocat-wrapped-banner-seen")) return;
      sessionStorage.setItem("allocat-wrapped-banner-seen", "1");
    } catch {
      /* storage blocked: count this view anyway */
    }
    track("wrapped_banner_viewed");
  }, []);

  const dismiss = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    track("wrapped_banner_dismissed");
    onDismiss();
  };
  return (
    <Link href="/wrapped" className={`${s.banner} ${wrappedFontVars}`} aria-label="Open your 2026 Wrapped" onClick={() => track("wrapped_entry_clicked", { source: "banner" })}>
      {/* Designed on a 400×200 canvas and scaled to the banner's width, so the
          layout holds on every screen; fonts cancel Android's text zoom. */}
      <FitCanvas width={400} height={200} fit="width" style={{ position: "absolute", inset: 0 }}>
      <div className={s.art}>
      <span className={s.mesh} aria-hidden />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/logo-white.svg" alt="AlloCat" className={s.logo} />
      <span className={s.tag}>
        a little letter for you
        <svg viewBox="0 0 120 10" className={s.squiggle} aria-hidden preserveAspectRatio="none">
          <path d="M2 6 C 14 1, 22 9, 34 5 S 56 1, 68 5 S 90 9, 102 4 S 114 3, 118 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
      <span className={s.headline}>
        <span className={s.serif}>your money,</span>
        <span className={s.sans}>wrapped.</span>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COIN} alt="" className={`${s.coin} ${s.coinA}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COIN} alt="" className={`${s.coin} ${s.coinB}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COIN} alt="" className={`${s.coin} ${s.coinC}`} />
      <span className={s.cta}>
        Open your
        <br />
        letter ↘
      </span>
      <button type="button" aria-label="Dismiss" className={s.close} onClick={dismiss}>
        <Icon name="solar:close-linear" style={{ fontSize: 18 }} />
      </button>
      </div>
      </FitCanvas>
    </Link>
  );
}
