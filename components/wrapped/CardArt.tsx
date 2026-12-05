/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
import type { CSSProperties } from "react";
import type { Persona } from "@/lib/wrapped/persona";
import type { CardBlocks } from "@/lib/wrapped/slides";

/**
 * The Wrapped share poster, in the dashboard banner's style: dark-green
 * texture, white AlloCat logo, gold rupee coins, a light note with a lime
 * squiggle, the persona as script + light sans ("Clarity / before you build"),
 * time saved as a large light figure, and a serif footer.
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
  /** Allura — thin connected script (the persona's first line). */
  script: string;
  /** Montserrat 300/400 — light geometric sans (headline + body). */
  sans: string;
  /** Cormorant Garamond 500 — refined serif (footer). */
  serif: string;
}

/** DOM-only entrance animation classes; Satori gets none. */
export interface CardArtAnim {
  /** Rise-in for the text blocks. */
  rise: string;
  /** Pop-in for the coins. */
  pop: string;
}

interface Props {
  persona: Persona;
  card: CardBlocks;
  images: CardArtImages;
  fonts: CardArtFonts;
  scale: number;
  anim?: CardArtAnim;
  /** Font-size unit; the DOM passes one that cancels device text zoom. Default: plain px. */
  fontUnit?: (n: number) => number | string;
}

const CREAM = "#f3eee6";
const INK = "#141210";
const LIME = "#c6ee4d";
const SOFT = "rgba(243,238,230,0.82)";

export function CardArt({ persona, card, images, fonts, scale, anim, fontUnit }: Props) {
  const px = (n: number) => n * scale;
  const fpx = fontUnit ?? px;
  let step = 0;
  /** className + staggered delay for DOM entrances; nothing for Satori. */
  const enter = (kind: "rise" | "pop", base: number): { className?: string; style?: CSSProperties } => {
    if (!anim) return {};
    return { className: anim[kind], style: { animationDelay: `${base + 0.1 * step++}s` } };
  };
  const full: CSSProperties = { position: "absolute", left: 0, top: 0, width: px(360), height: px(640) };
  const line2Size = persona.line2.length > 9 ? 42 : 54;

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
  const heroIn = enter("rise", 1.3);
  // "≈" is drawn separately and smaller than the number it qualifies.
  const approx = card.hero?.value.startsWith("≈") ?? false;
  const heroText = approx ? card.hero!.value.slice(1) : card.hero?.value ?? "";
  const heroSize = heroText.length > 8 ? 58 : 76;

  return (
    <div style={{ width: px(360), height: px(640), display: "flex", position: "relative", overflow: "hidden", color: CREAM, background: "#12301c" }}>
      <img src={images.back} style={full} />

      {/* Logo */}
      <img src={images.logoLight} style={{ position: "absolute", left: px(24), top: px(30), height: px(24), width: px(77) }} />

      {/* Coins, top right */}
      {coin({ right: px(18), top: px(52), width: px(118), height: px(118) }, 0.6)}
      {coin({ right: px(128), top: px(40), width: px(54), height: px(54) }, 0.75)}
      {coin({ right: px(122), top: px(150), width: px(38), height: px(38) }, 0.85)}

      {/* Note + lime squiggle */}
      <div className={note.className} style={{ position: "absolute", left: px(24), top: px(200), display: "flex", flexDirection: "column", alignItems: "flex-start", ...note.style }}>
        <div style={{ display: "flex", fontFamily: fonts.sans, fontWeight: 300, fontSize: fpx(15), letterSpacing: px(0.2), color: SOFT }}>in 2026 you were</div>
        <svg width={px(128)} height={px(9)} viewBox="0 0 120 10" style={{ marginTop: px(4) }}>
          <path d="M2 6 C 14 1, 22 9, 34 5 S 56 1, 68 5 S 90 9, 102 4 S 114 3, 118 5" fill="none" stroke={LIME} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </div>

      {/* Persona: script line over a light-sans line */}
      <div className={personaIn.className} style={{ position: "absolute", left: px(22), right: px(20), top: px(236), display: "flex", flexDirection: "column", alignItems: "flex-start", ...personaIn.style }}>
        <div style={{ display: "flex", fontFamily: fonts.script, fontSize: fpx(68), lineHeight: 0.95, color: CREAM }}>{persona.line1}</div>
        <div style={{ display: "flex", fontFamily: fonts.sans, fontWeight: 400, fontSize: fpx(line2Size), letterSpacing: px(-line2Size * 0.04), lineHeight: 1, marginTop: px(-4), color: CREAM }}>{persona.line2}</div>
        <div style={{ display: "flex", fontFamily: fonts.sans, fontWeight: 300, fontSize: fpx(15), marginTop: px(12), color: SOFT }}>{persona.proof}</div>
      </div>

      {/* Time saved (or spends tracked) — a large light figure */}
      {card.hero && (
        <div className={heroIn.className} style={{ position: "absolute", left: px(22), right: px(24), top: px(420), display: "flex", flexDirection: "column", alignItems: "flex-start", ...heroIn.style }}>
          <div style={{ display: "flex", alignItems: "center", fontFamily: fonts.sans, fontWeight: 300, fontSize: fpx(heroSize), letterSpacing: px(-heroSize * 0.05), lineHeight: 1, whiteSpace: "nowrap", color: CREAM }}>
            {approx && <div style={{ display: "flex", fontSize: fpx(heroSize * 0.42), letterSpacing: 0, marginRight: px(6), color: SOFT }}>≈</div>}
            <div style={{ display: "flex" }}>{heroText}</div>
          </div>
          <div style={{ display: "flex", fontFamily: fonts.sans, fontWeight: 300, fontSize: fpx(15), lineHeight: 1.35, marginTop: px(8), maxWidth: px(280), color: SOFT }}>{card.hero.label}</div>
        </div>
      )}

      {/* Footer */}
      <div style={{ position: "absolute", left: px(24), right: px(24), bottom: px(24), display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: fonts.serif, fontWeight: 500, fontSize: fpx(12.5), letterSpacing: px(0.3), color: SOFT }}>
        <div style={{ display: "flex" }}>your money, wrapped.</div>
        <div style={{ display: "flex" }}>allocat.xyz</div>
      </div>
    </div>
  );
}
