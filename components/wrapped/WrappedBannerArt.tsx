"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { X } from "lucide-react";
import { wrappedFontVars } from "./fonts";
import s from "./banner.module.css";

/**
 * Dashboard banner in Wrapped's own language over a plain dark-green photo,
 * the white AlloCat logo, serif + Archivo Black headline on a bar in the user's accent colour, a frosted 2026 · Wrapped pill, a floating
 * cluster of gold rupee coins and a corner call to action.
 */
/** Owner-supplied rupee coin (public/wrapped/coins/SOURCE.txt), for every user. */
const COIN = "/wrapped/coins/rupee.png";

export default function WrappedBannerArt({ onDismiss }: { onDismiss: () => void }) {
  const dismiss = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDismiss();
  };
  return (
    <Link href="/wrapped" className={`${s.banner} ${wrappedFontVars}`} aria-label="Open your 2026 Wrapped">
      <span className={s.mesh} aria-hidden />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/logo-white.svg" alt="AlloCat" className={s.logo} />
      <span className={s.tag}>2026 · Wrapped</span>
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
        <X size={18} strokeWidth={2.2} />
      </button>
    </Link>
  );
}
