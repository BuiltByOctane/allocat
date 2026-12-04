/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
import type { CSSProperties } from "react";
import type { Persona } from "@/lib/wrapped/persona";
import type { CardBlocks } from "@/lib/wrapped/slides";

/**
 * The Wrapped share poster, in the dashboard banner's style: dark-green
 * texture, white AlloCat logo, a handwritten note with a lime squiggle, the
 * persona as cream serif + Archivo Black on a lime bar, gold rupee coins,
 * frosted stat tiles and time saved as the second headline.
 *
 * Laid out on the 360×640 grid × `scale`. ONE layout for both renderers:
 *  - next/og (Satori) in app/api/wrapped/card/[token]/render.tsx → the PNG
 *  - the DOM, in the in-app reveal slide (with entrance animations)
 * So it only uses what Satori supports: inline styles, flex, absolute
 * positioning, <img>, solid borders, rgba fills. No hooks, no "use client".
 */

export interface CardArtImages {
  /** Pre-baked 1080×1920 background (public/wrapped/layers/back.jpg). */
  back: string;
  /** White AlloCat logo. */
  logoLight: string;
  /** Gold rupee coin (public/wrapped/coins/rupee.png). */
  coin: string;
}

export interface CardArtFonts {
  /** Fraunces (600 + 900). */
  serif: string;
  /** Archivo Black. */
  sans: string;
  /** Instrument Serif italic. */
  script: string;
  /** Inter Tight (600 + 800). */
  ui: string;
}

/** DOM-only entrance animation classes; Satori gets none. */
export interface CardArtAnim {
  /** Rise-in for the text blocks. */
  rise: string;
  /** Pop-in for tiles, coins and the hero. */
  pop: string;
}

interface Props {
  persona: Persona;
  card: CardBlocks;
  images: CardArtImages;
  fonts: CardArtFonts;
  scale: number;
  anim?: CardArtAnim;
}

const CREAM = "#f3eee6";
const INK = "#141210";
const LIME = "#c6ee4d";

export function CardArt({ persona, card, images, fonts, scale, anim }: Props) {
  const px = (n: number) => n * scale;
  let step = 0;
  /** className + staggered delay for DOM entrances; nothing for Satori. */
  const enter = (kind: "rise" | "pop", base: number): { className?: string; style?: CSSProperties } => {
    if (!anim) return {};
    return { className: anim[kind], style: { animationDelay: `${base + 0.1 * step++}s` } };
  };
  const full: CSSProperties = { position: "absolute", left: 0, top: 0, width: px(360), height: px(640) };
  const line2Size = persona.line2.length > 9 ? 42 : 56;
  const hasStats = card.stats.length > 0;
  // Up to three tiles across 312px; one or two stay tile-sized, not stretched.
  const tileW = Math.min(100.6, card.stats.length ? (312 - 10 * (card.stats.length - 1)) / card.stats.length : 0);

  const coin = (style: CSSProperties, base: number) => {
    const e = enter("pop", base);
    return (
      <div className={e.className} style={{ position: "absolute", display: "flex", ...style, ...e.style }}>
        <img src={images.coin} style={{ width: "100%", height: "100%" }} />
      </div>
    );
  };

  const note = enter("rise", 0.2);
  const personaIn = enter("rise", 0.35);
  const statsIn = enter("pop", 0.9);
  const heroIn = enter("rise", 1.3);

  return (
    <div style={{ width: px(360), height: px(640), display: "flex", position: "relative", overflow: "hidden", color: CREAM, background: "#12301c" }}>
      <img src={images.back} style={full} />

      {/* Logo */}
      <img src={images.logoLight} style={{ position: "absolute", left: px(24), top: px(30), height: px(24), width: px(77) }} />

      {/* Coins, top right */}
      {coin({ right: px(18), top: px(52), width: px(118), height: px(118) }, 0.6)}
      {coin({ right: px(128), top: px(40), width: px(54), height: px(54) }, 0.75)}
      {coin({ right: px(122), top: px(150), width: px(38), height: px(38) }, 0.85)}

      {/* Handwritten note + squiggle */}
      <div className={note.className} style={{ position: "absolute", left: px(24), top: px(194), display: "flex", flexDirection: "column", alignItems: "flex-start", ...note.style }}>
        <div style={{ display: "flex", fontFamily: fonts.script, fontStyle: "italic", fontSize: px(24), lineHeight: 1, transform: "rotate(-3deg)" }}>in 2026 you were</div>
        <svg width={px(180)} height={px(10)} viewBox="0 0 120 10" style={{ marginTop: px(3), transform: "rotate(-3deg)" }}>
          <path d="M2 6 C 14 1, 22 9, 34 5 S 56 1, 68 5 S 90 9, 102 4 S 114 3, 118 5" fill="none" stroke={LIME} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </div>

      {/* Persona */}
      <div className={personaIn.className} style={{ position: "absolute", left: px(24), right: px(24), top: px(242), display: "flex", flexDirection: "column", alignItems: "flex-start", ...personaIn.style }}>
        <div style={{ display: "flex", fontFamily: fonts.serif, fontWeight: 600, fontSize: px(40), letterSpacing: px(-1.6), lineHeight: 0.9 }}>{persona.line1}</div>
        <div style={{ display: "flex", position: "relative", marginTop: px(4) }}>
          <div style={{ position: "absolute", left: px(-6), right: px(-8), top: px(line2Size * 0.1), bottom: px(line2Size * 0.04), background: LIME }} />
          <div style={{ position: "relative", display: "flex", fontFamily: fonts.sans, fontSize: px(line2Size), letterSpacing: px(-line2Size * 0.055), lineHeight: 0.95, color: INK }}>{persona.line2}</div>
        </div>
        <div style={{ display: "flex", fontFamily: fonts.ui, fontWeight: 600, fontSize: px(13), marginTop: px(10), color: "rgba(243,238,230,0.78)" }}>{persona.proof}</div>
      </div>

      {/* Frosted stat tiles */}
      {hasStats && (
        <div className={statsIn.className} style={{ position: "absolute", left: px(24), top: px(388), width: px(312), display: "flex", ...statsIn.style }}>
          {card.stats.map((st, i) => (
            <div
              key={st.kind}
              style={{
                width: px(tileW),
                marginLeft: i ? px(10) : 0,
                height: px(86),
                borderRadius: px(16),
                background: "rgba(255,255,255,0.12)",
                border: `${px(1)}px solid rgba(255,255,255,0.28)`,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                justifyContent: "center",
                padding: `0 ${px(12)}px`,
              }}
            >
              <div style={{ display: "flex", fontFamily: fonts.sans, fontSize: px(26), letterSpacing: px(-1.2), lineHeight: 1 }}>{st.value}</div>
              <div style={{ display: "flex", fontFamily: fonts.ui, fontWeight: 600, fontSize: px(11), marginTop: px(6), color: "rgba(243,238,230,0.78)" }}>{st.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Time saved (or spends tracked) — the second headline */}
      {card.hero && (
        <div className={heroIn.className} style={{ position: "absolute", left: px(24), right: px(24), top: px(hasStats ? 500 : 410), display: "flex", flexDirection: "column", alignItems: "flex-start", ...heroIn.style }}>
          <div style={{ display: "flex", position: "relative" }}>
            <div style={{ position: "absolute", left: px(-6), right: px(-8), top: px(6), bottom: px(2), background: LIME }} />
            <div style={{ position: "relative", display: "flex", fontFamily: fonts.sans, fontSize: px(card.hero.value.length > 8 ? 40 : 52), letterSpacing: px(-2.4), lineHeight: 0.95, color: INK, whiteSpace: "nowrap" }}>{card.hero.value}</div>
          </div>
          <div style={{ display: "flex", fontFamily: fonts.ui, fontWeight: 700, fontSize: px(14), marginTop: px(8) }}>{card.hero.label}</div>
        </div>
      )}

      {/* Footer */}
      <div style={{ position: "absolute", left: px(24), right: px(24), bottom: px(24), display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: fonts.ui, fontWeight: 700, fontSize: px(12), color: "rgba(243,238,230,0.85)" }}>
        <div style={{ display: "flex", fontFamily: fonts.script, fontStyle: "italic", fontSize: px(17), color: CREAM }}>your money, wrapped.</div>
        <div style={{ display: "flex" }}>allocat.xyz</div>
      </div>
    </div>
  );
}
