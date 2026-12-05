"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/** Small holly sprig to sit inline after a page title. Berries glint softly. */
export function HollySprig({ className = "" }: { className?: string }) {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <span aria-hidden className={`festive-fade inline-block align-[0.12em] ${className}`}>
      <svg width={20} height={16} viewBox="0 0 20 16" className="festive-sway block">
        <path
          d="M10 9 C7 9.5 4.5 8 2.6 5.2 C4 5.6 4.6 4.4 4.2 3.4 C6 3.8 6.4 2.6 6.2 1.8 C8.4 3.4 9.8 6 10 9 Z"
          fill="#2f9e5b"
        />
        <path
          d="M10 9 C13 9.5 15.5 8 17.4 5.2 C16 5.6 15.4 4.4 15.8 3.4 C14 3.8 13.6 2.6 13.8 1.8 C11.6 3.4 10.2 6 10 9 Z"
          fill="#23804a"
        />
        <circle className="festive-glint" cx={8.4} cy={10.8} r={2.1} fill="#e23b3b" />
        <circle className="festive-glint" cx={11.6} cy={10.8} r={2.1} fill="#d42f2f" style={{ animationDelay: "0.8s" }} />
        <circle className="festive-glint" cx={10} cy={13.3} r={2.1} fill="#e8473f" style={{ animationDelay: "1.6s" }} />
      </svg>
    </span>
  );
}
