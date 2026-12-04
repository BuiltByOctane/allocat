"use client";

import WrappedBannerArt from "@/components/wrapped/WrappedBannerArt";

/** Dev-only: the dashboard banner at phone width, light theme then dark theme. */
export function BannerPreview() {
  return (
    <div style={{ display: "grid", gap: 24, padding: 16 }}>
      {[["#efeff0", ""], ["#0f0f12", "dark"]].map(([bg, theme]) => (
        <div key={bg} className={theme} style={{ background: bg, padding: 16, borderRadius: 24, maxWidth: 448, width: "100%", margin: "0 auto" }}>
          <WrappedBannerArt onDismiss={() => {}} />
        </div>
      ))}
    </div>
  );
}
