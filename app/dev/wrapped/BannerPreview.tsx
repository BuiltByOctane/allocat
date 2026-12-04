"use client";

import WrappedBannerArt from "@/components/wrapped/WrappedBannerArt";

/** Dev-only: the dashboard banner at phone width across themes and accent colours. */
export function BannerPreview() {
  const rows: { theme: "light" | "dark"; accent: string }[] = [
    { theme: "light", accent: "lime" },
    { theme: "light", accent: "tangerine" },
    { theme: "light", accent: "lemon" },
    { theme: "dark", accent: "purple" },
    { theme: "dark", accent: "blue" },
  ];
  return (
    <div style={{ display: "grid", gap: 16, padding: 16 }}>
      {rows.map(({ theme, accent }) => (
        <div
          key={`${theme}-${accent}`}
          className={theme}
          data-accent={accent === "lime" ? undefined : accent}
          style={{ background: theme === "dark" ? "#0f0f12" : "#efeff0", padding: 16, borderRadius: 24, maxWidth: 448, width: "100%", margin: "0 auto" }}
        >
          <WrappedBannerArt onDismiss={() => {}} />
        </div>
      ))}
    </div>
  );
}
