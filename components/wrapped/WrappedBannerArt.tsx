"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { X } from "lucide-react";
import { wrappedFontVars } from "./fonts";
import s from "./banner.module.css";

/**
 * Dashboard banner in Wrapped's own language over a softly blurred meadow photo
 * with bokeh light,
 * serif + Archivo Black headline on the pink bar, the sticker tag, the red
 * felt envelope with the letter peeking out, gold rupee coins
 * and a corner call to action.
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
      <span className={s.bokeh} aria-hidden />
      <span className={s.tag}>my 2026,<br />wrapped</span>
      <span className={s.headline}>
        <span className={s.serif}>your money,</span>
        <span className={s.sans}>wrapped.</span>
      </span>
      <Envelope className={s.envelope} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COIN} alt="" className={`${s.coin} ${s.coinA}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COIN} alt="" className={`${s.coin} ${s.coinB}`} />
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

/** The share card's red felt envelope, small: open flap, letter, front pocket. */
function Envelope({ className }: { className: string }) {
  return (
    <svg viewBox="-8 -8 316 316" className={className} aria-hidden>
      {/* back + open flap, white cut-out edge */}
      <path d="M4 120 L138 8 Q150 -2 162 8 L296 120 Z" fill="#8a1e22" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
      <rect y="118" width="300" height="180" fill="#7e1b1f" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
      <path d="M4 120 L138 8 Q150 -2 162 8 L296 120 Z" fill="#8a1e22" />
      {/* letter */}
      <rect x="34" y="40" width="232" height="210" fill="#ede7e1" stroke="#fff" strokeWidth="6" />
      <image href="/wrapped/mark.svg" x="127" y="50" width="46" height="48" />
      <rect x="64" y="104" width="172" height="4" fill="#c7bcae" />
      <rect x="64" y="122" width="78" height="12" rx="3" fill="#cfc6b8" />
      <rect x="84" y="144" width="132" height="22" rx="4" fill="#c6ee4d" />
      {/* front pocket */}
      <path d="M0 118 L134 206 Q150 216 166 206 L300 118 L300 298 L0 298 Z" fill="#932226" />
      <path d="M0 298 L128 222 Q150 208 172 222 L300 298 Z" fill="#9e2529" />
      <path d="M0 298 L128 222 Q150 208 172 222 L300 298" fill="none" stroke="#6e1518" strokeWidth="2" opacity=".7" />
      <path d="M0 118 L134 206 Q150 216 166 206 L300 118" fill="none" stroke="#b5383c" strokeWidth="2.4" opacity=".8" />
      <rect y="118" width="300" height="180" fill="none" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
    </svg>
  );
}
