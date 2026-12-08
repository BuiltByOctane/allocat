"use client";

import { useFestive } from "@/lib/hooks/useFestive";

/** A tiny Santa hat that perches on a corner of its (relative) parent and sways. */
export function SantaHat({ className = "" }: { className?: string }) {
  const { on } = useFestive();
  if (!on) return null;

  return (
    <span aria-hidden className={`festive-fade pointer-events-none absolute z-10 ${className}`}>
      <svg width={26} height={24} viewBox="0 0 24 22" className="festive-sway block overflow-visible">
        {/* cone */}
        <path d="M3.5 16 Q6.5 4.5 14.5 3.5 Q19.8 3 21 8.6 Q17.4 7.8 17.6 16 Z" fill="#e23b3b" />
        <path d="M14.5 3.5 Q19.8 3 21 8.6 Q18.6 8 17.8 10.5 Q17.3 6 14.5 3.5 Z" fill="#b92b2b" />
        {/* pom-pom */}
        <circle cx={21} cy={9} r={2.6} fill="#fff" />
        {/* fur band */}
        <rect x={1.5} y={14.6} width={18.5} height={5.4} rx={2.7} fill="#fff" />
        <rect x={1.5} y={17.6} width={18.5} height={2.4} rx={1.2} fill="#000" opacity={0.06} />
      </svg>
    </span>
  );
}
