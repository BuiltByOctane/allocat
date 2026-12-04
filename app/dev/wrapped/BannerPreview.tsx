"use client";

import WrappedBannerArt from "@/components/wrapped/WrappedBannerArt";
import { getCurrencyDef } from "@/lib/currency/catalog";

/** Dev-only: the dashboard banner at phone width (light + dark). */
export function BannerPreview() {
  return (
    <div style={{ display: "grid", gap: 24, padding: 16 }}>
      {([["#efeff0", "INR"], ["#0f0f12", "USD"]] as const).map(([bg, cur]) => (
        <div key={bg} style={{ background: bg, padding: 16, borderRadius: 24, maxWidth: 448, width: "100%", margin: "0 auto" }}>
          <WrappedBannerArt onDismiss={() => {}} symbol={getCurrencyDef(cur).symbol} />
        </div>
      ))}
    </div>
  );
}
