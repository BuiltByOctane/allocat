"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { X } from "lucide-react";
import { wrappedFontVars } from "./fonts";
import s from "./banner.module.css";

/**
 * Dashboard banner: Wrapped's own type and pieces (serif + Archivo Black
 * headline on a pink highlight, sticker tag, dot pill, 3D sticker) over a
 * soft aqua → lime → green mesh.
 */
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
      <span className={s.pill}>Open your letter</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/3d/mail.png" alt="" className={s.mail} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/3d/star.png" alt="" className={s.star} />
      <button type="button" aria-label="Dismiss" className={s.close} onClick={dismiss}>
        <X size={18} strokeWidth={2.2} />
      </button>
    </Link>
  );
}
