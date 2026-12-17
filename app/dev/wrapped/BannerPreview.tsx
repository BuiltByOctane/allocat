"use client";

import WrappedBannerArt from "@/components/wrapped/WrappedBannerArt";

/** Dev-only: the Home banner at phone width in both themes. */
export function BannerPreview() {
  const themes = ["light", "dark"] as const;
  return (
    <div style={{ display: "grid", gap: 16, padding: 16 }}>
      {themes.map((theme) => (
        <div
          key={theme}
          className={theme}
          data-theme={theme}
          style={{
            background: "var(--screen-bg), var(--phone-bg)",
            padding: 16,
            borderRadius: 24,
            maxWidth: 448,
            width: "100%",
            margin: "0 auto",
          }}
        >
          <WrappedBannerArt onDismiss={() => {}} />
        </div>
      ))}
    </div>
  );
}
