"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { X } from "lucide-react";
import { wrappedFontVars } from "./fonts";
import s from "./banner.module.css";

/**
 * Dashboard banner in Wrapped's own language: cream / pink / lime / sage mesh,
 * serif + Archivo Black headline on the pink bar, the sticker tag, the red
 * felt envelope with the letter peeking out, banknotes printed with the user's currency symbol
 * and a corner call to action.
 */
export default function WrappedBannerArt({ onDismiss, symbol }: { onDismiss: () => void; symbol: string }) {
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
      <Banknote symbol={symbol} className={`${s.note} ${s.noteA}`} />
      <Banknote symbol={symbol} className={`${s.note} ${s.noteB}`} />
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

/** A banknote in the Wrapped palette, printed with the user's currency symbol. */
function Banknote({ symbol, className }: { symbol: string; className: string }) {
  const size = symbol.length > 2 ? 22 : symbol.length > 1 ? 28 : 36;
  return (
    <svg viewBox="-6 -6 212 112" className={className} aria-hidden>
      <rect width="200" height="100" rx="10" fill="#c6ee4d" stroke="#fff" strokeWidth="6" />
      <rect x="10" y="10" width="180" height="80" rx="6" fill="none" stroke="#5d7a12" strokeWidth="2" strokeDasharray="5 4" opacity=".6" />
      <path d="M0 70 Q50 50 100 70 T200 70 V100 H0 Z" fill="#a8d63a" opacity=".55" />
      <circle cx="100" cy="50" r="30" fill="#f3eee6" stroke="#1d1d1d" strokeWidth="2.5" />
      <text x="100" y="51" textAnchor="middle" dominantBaseline="central" fontFamily="var(--wr-sans)" fontSize={size} fill="#141210">
        {symbol}
      </text>
      <circle cx="30" cy="30" r="7" fill="#f3eee6" opacity=".9" />
      <circle cx="170" cy="70" r="7" fill="#f3eee6" opacity=".9" />
    </svg>
  );
}

