"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { X } from "lucide-react";
import { wrappedFontVars } from "./fonts";
import s from "./banner.module.css";

/** The banner itself: baked paper + envelope art, live text on the left. */
export default function WrappedBannerArt({ onDismiss }: { onDismiss: () => void }) {
  const dismiss = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDismiss();
  };
  return (
    <Link href="/wrapped" className={`${s.banner} ${wrappedFontVars}`} aria-label="Open your 2026 Wrapped">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/layers/banner.jpg" alt="" className={s.art} />
      <span className={s.tag}>my 2026,<br />wrapped</span>
      <span className={s.copy}>
        <span className={s.line1}>your year,</span>
        <span className={s.line2}>wrapped.</span>
        <span className={s.cta}>Open your letter →</span>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/3d/star.png" alt="" className={`${s.sticker} ${s.star}`} />
      <button type="button" aria-label="Dismiss" className={s.close} onClick={dismiss}>
        <X size={14} strokeWidth={2.6} />
      </button>
    </Link>
  );
}
