"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { X } from "lucide-react";
import { wrappedFontVars } from "./fonts";
import s from "./banner.module.css";

/**
 * Dashboard banner in Wrapped's own language over a plain dark-green photo,
 * serif + Archivo Black headline on the pink bar, the sticker tag, a cream
 * envelope with a gold seal and the letter peeking out, gold rupee coins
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

/**
 * Cream paper envelope with a gold wax seal: echoes the cream type and the gold
 * coins against the dark-green photo (the share card keeps its red envelope).
 */
function Envelope({ className }: { className: string }) {
  return (
    <svg viewBox="-8 -8 316 316" className={className} aria-hidden>
      <defs>
        <linearGradient id="wb-flap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ded3bf" />
          <stop offset="1" stopColor="#cfc2aa" />
        </linearGradient>
        <linearGradient id="wb-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#efe7d6" />
          <stop offset="1" stopColor="#e6dcc7" />
        </linearGradient>
        <linearGradient id="wb-bottom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f0e3" />
          <stop offset="1" stopColor="#eae1cd" />
        </linearGradient>
        <radialGradient id="wb-seal" cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fbe3a4" />
          <stop offset="0.45" stopColor="#e2b45a" />
          <stop offset="1" stopColor="#a8762a" />
        </radialGradient>
      </defs>
      {/* back + open flap */}
      <path d="M4 120 L138 8 Q150 -2 162 8 L296 120 Z" fill="url(#wb-flap)" />
      <rect y="118" width="300" height="180" rx="6" fill="#d9cdb6" />
      {/* letter */}
      <rect x="34" y="40" width="232" height="210" rx="3" fill="#fffdf8" />
      <image href="/wrapped/mark.svg" x="127" y="54" width="46" height="48" />
      <rect x="64" y="108" width="172" height="3" fill="#d8cfbd" />
      <rect x="64" y="124" width="78" height="11" rx="3" fill="#e3dccd" />
      <rect x="84" y="144" width="132" height="20" rx="4" fill="#c6ee4d" />
      {/* front pocket */}
      <path d="M0 118 L134 206 Q150 216 166 206 L300 118 L300 292 Q300 298 294 298 L6 298 Q0 298 0 292 Z" fill="url(#wb-side)" />
      <path d="M0 298 L128 222 Q150 208 172 222 L300 298 Z" fill="url(#wb-bottom)" />
      <path d="M0 298 L128 222 Q150 208 172 222 L300 298" fill="none" stroke="#cbbd9f" strokeWidth="2" />
      <path d="M0 118 L134 206 Q150 216 166 206 L300 118" fill="none" stroke="#fffaf0" strokeWidth="2.5" opacity=".9" />
      {/* gold wax seal with the cat */}
      <circle cx="150" cy="214" r="30" fill="url(#wb-seal)" stroke="#9a6a22" strokeWidth="2" />
      <circle cx="150" cy="214" r="22" fill="none" stroke="#f6d68a" strokeWidth="1.5" opacity=".7" />
      <image href="/wrapped/mark.svg" x="137" y="200" width="26" height="27" opacity=".85" />
    </svg>
  );
}
