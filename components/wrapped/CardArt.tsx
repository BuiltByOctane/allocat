/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
import type { CSSProperties } from "react";
import type { Persona } from "@/lib/wrapped/persona";
import type { CardBlocks, CardStat } from "@/lib/wrapped/slides";

/**
 * The Wrapped share card (paper envelope + letter), laid out on the 360×640
 * mockup grid × `scale`. ONE layout for both renderers:
 *  - next/og (Satori) in app/api/wrapped/card/[token]/render.tsx → the PNG
 *  - the DOM, in the in-app reveal slide (with entrance animations)
 * So it only uses what Satori supports: inline styles, flex, absolute
 * positioning, <img>, solid/dashed borders. No hooks, no "use client".
 * Mockup: docs/superpowers/specs/2026-12-04-allocat-wrapped-mockups/share-card.html
 */

export interface CardArtImages {
  back: string;
  card: string;
  front: string;
  logo: string;
  /** White logo for the footer, which sits on the dark background. */
  logoLight: string;
  star: string;
  trophy: string;
  coin: string;
  heroIcon: string;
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
  /** Letter card + its text: slides up out of the envelope. */
  letter: string;
  /** Pop-in for stamps, tags, hero and stickers. */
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

const INK = "#141210";
const PAPER = "#f3eee6";
const LIME = "#c6ee4d";
/** Bottom edge of the envelope pocket on the 360×640 grid (front.png: top 276 + 220). */
const ENVELOPE_BOTTOM = 496;
/** Stamp / postmark / label centres on the envelope, for 1–3 stats. */
const CENTRES: Record<number, number[]> = { 1: [180], 2: [128, 232], 3: [86, 181, 272] };

export function CardArt({ persona, card, images, fonts, scale, anim }: Props) {
  const px = (n: number) => n * scale;
  let popIndex = 0;
  /** className + staggered delay for DOM pops; nothing for Satori. */
  const pop = (base = 1.6): { className?: string; delay?: CSSProperties } => {
    if (!anim) return {};
    const d = base + 0.12 * popIndex++;
    return { className: anim.pop, delay: { animationDelay: `${d}s` } };
  };
  const full: CSSProperties = { position: "absolute", left: 0, top: 0, width: px(360), height: px(640) };
  const centres = CENTRES[card.stats.length] ?? [];
  const line2Size = persona.line2.length > 9 ? 34 : 44;

  const tag = (text: string[], pos: CSSProperties, rotate: number, pill: boolean) => {
    const p = pop(2.3);
    return (
      <div className={p.className} style={{ position: "absolute", top: 0, ...pos, ...p.delay, display: "flex" }}>
        <div style={{ transform: `rotate(${rotate}deg)`, background: pill ? "#e9dcae" : PAPER, borderRadius: pill ? px(40) : px(9), border: `${px(1.5)}px solid #1d1d1d`, boxShadow: `${px(3)}px ${px(3)}px 0 rgba(0,0,0,.18)`, padding: `${px(7)}px ${px(13)}px`, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: fonts.ui, fontWeight: 800, fontSize: px(15), lineHeight: 1, letterSpacing: px(-0.4), color: INK }}>
          {text.map((t) => (
            <div key={t} style={{ display: "flex" }}>{t}</div>
          ))}
        </div>
      </div>
    );
  };

  const statPiece = (stat: CardStat, cx: number) => {
    const p = pop(1.9);
    const value = (
      <div style={{ fontFamily: fonts.sans, fontSize: px(stat.kind === "net_worth" ? 20 : 24), letterSpacing: px(-1), lineHeight: 1, display: "flex" }}>{stat.value}</div>
    );
    const label = (
      <div style={{ fontFamily: fonts.ui, fontWeight: 800, fontSize: px(10.5), lineHeight: 1.1, marginTop: px(3), textAlign: "center", display: "flex", justifyContent: "center" }}>{stat.label}</div>
    );
    let inner;
    let box: CSSProperties;
    if (stat.kind === "on_plan") {
      box = { left: px(cx - 42), top: px(392) };
      inner = (
        <div style={{ width: px(84), height: px(96), background: "#f6f1e8", padding: px(6), transform: "rotate(-6deg)", display: "flex", border: `${px(2)}px dashed #d8cfbf`, boxShadow: `0 ${px(2)}px ${px(4)}px rgba(0,0,0,.3)` }}>
          <div style={{ flex: 1, background: "#e9dcae", border: `${px(1.5)}px solid #1d1d1d`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: px(4) }}>
            {value}
            {label}
          </div>
        </div>
      );
    } else if (stat.kind === "debt") {
      box = { left: px(cx - 45), top: px(402) };
      inner = (
        <div style={{ width: px(90), height: px(90), borderRadius: px(90), background: PAPER, border: `${px(2)}px solid #1d1d1d`, display: "flex", alignItems: "center", justifyContent: "center", transform: "rotate(9deg)", boxShadow: `0 ${px(3)}px ${px(6)}px rgba(0,0,0,.3)` }}>
          <div style={{ width: px(78), height: px(78), borderRadius: px(90), border: `${px(1.5)}px solid #1d1d1d`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            {value}
            {label}
          </div>
        </div>
      );
    } else {
      box = { left: px(cx - 43), top: px(410) };
      inner = (
        <div style={{ width: px(86), background: PAPER, borderRadius: px(6), border: `${px(1.5)}px solid #1d1d1d`, boxShadow: `${px(3)}px ${px(3)}px 0 rgba(0,0,0,.25)`, padding: `${px(7)}px ${px(6)}px`, display: "flex", flexDirection: "column", alignItems: "center", transform: "rotate(-4deg)" }}>
          {value}
          {label}
        </div>
      );
    }
    return (
      <div key={stat.kind} className={p.className} style={{ position: "absolute", ...box, ...p.delay, display: "flex" }}>
        {inner}
      </div>
    );
  };

  const sticker = (src: string, style: CSSProperties, rotate: number) => {
    const p = pop(2.6);
    return (
      <div className={p.className} style={{ position: "absolute", display: "flex", ...style, ...p.delay }}>
        <img src={src} style={{ width: "100%", height: "100%", transform: `rotate(${rotate}deg)` }} />
      </div>
    );
  };

  const letterAnim = anim ? { className: anim.letter } : {};
  const heroPop = pop(2.2);

  return (
    <div style={{ width: px(360), height: px(640), display: "flex", position: "relative", overflow: "hidden", color: INK }}>
      <img src={images.back} style={full} />
      {/* Static clip at the envelope's bottom edge (y=496): while the letter
          slides up from inside the envelope it must never show below it. */}
      <div style={{ position: "absolute", left: 0, top: 0, width: px(360), height: px(ENVELOPE_BOTTOM), overflow: "hidden", display: "flex" }}>
        <div {...letterAnim} style={{ ...full, display: "flex" }}>
          <img src={images.card} style={full} />
          {/* Letter content */}
          <div style={{ position: "absolute", left: px(58), top: px(122), width: px(244), display: "flex", flexDirection: "column", alignItems: "center", paddingTop: px(16) }}>
            <img src={images.logo} style={{ height: px(20), width: px(64) }} />
            <div style={{ width: px(208), height: 0, borderTop: `${px(2)}px dashed #c7bcae`, marginTop: px(6), marginBottom: px(6) }} />
            <div style={{ alignSelf: "flex-start", marginLeft: px(18), fontFamily: fonts.script, fontStyle: "italic", fontSize: px(19), display: "flex" }}>dear you,</div>
            <div style={{ fontFamily: fonts.ui, fontWeight: 800, fontSize: px(12), marginTop: px(2), display: "flex" }}>in 2026 you were</div>
            <div style={{ fontFamily: fonts.serif, fontWeight: 600, fontSize: px(28), letterSpacing: px(-1.1), lineHeight: 0.85, marginTop: px(6), display: "flex" }}>{persona.line1}</div>
            <div style={{ display: "flex", position: "relative", marginTop: px(2) }}>
              <div style={{ position: "absolute", left: px(-6), right: px(-6), bottom: px(4), height: px(line2Size * 0.4), background: LIME }} />
              <div style={{ position: "relative", fontFamily: fonts.sans, fontSize: px(line2Size), letterSpacing: px(-line2Size * 0.055), lineHeight: 0.9, display: "flex" }}>{persona.line2}</div>
            </div>
            <div style={{ fontFamily: fonts.ui, fontWeight: 600, fontSize: px(11), color: "#555", marginTop: px(4), display: "flex" }}>{persona.proof}</div>
          </div>
        </div>
      </div>
      <img src={images.front} style={full} />

      {tag(["my 2026,", "wrapped"], { left: px(14), top: px(16) }, -6, false)}
      {tag(["you've got", "mail!"], { right: px(12), top: px(20) }, 7, true)}

      {card.stats.map((s, i) => statPiece(s, centres[i]))}

      {card.hero && (
        <div className={heroPop.className} style={{ position: "absolute", left: px(38), width: px(284), top: px(504), display: "flex", ...heroPop.delay }}>
          <div style={{ flex: 1, background: PAPER, transform: "rotate(-2deg)", padding: `${px(7)}px ${px(14)}px`, display: "flex", alignItems: "center", justifyContent: "center", border: `${px(3)}px solid #fff`, boxShadow: `0 ${px(4)}px ${px(10)}px rgba(0,0,0,.22)` }}>
            <img src={images.heroIcon} style={{ width: px(58), height: px(58), marginRight: px(12) }} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", position: "relative" }}>
                <div style={{ position: "absolute", left: px(-4), right: px(-6), bottom: px(4), height: px(22), background: LIME }} />
                <div style={{ position: "relative", fontFamily: fonts.sans, fontSize: px(card.hero.value.length > 8 ? 30 : card.hero.value.length > 6 ? 40 : 50), letterSpacing: px(-2), lineHeight: 0.9, whiteSpace: "nowrap", display: "flex" }}>{card.hero.value}</div>
              </div>
              <div style={{ fontFamily: fonts.ui, fontWeight: 800, fontSize: px(12.5), lineHeight: 1.2, marginTop: px(4), maxWidth: px(180), display: "flex" }}>{card.hero.label}</div>
            </div>
          </div>
        </div>
      )}

      <div style={{ position: "absolute", left: 0, width: px(360), bottom: px(8), display: "flex", justifyContent: "center", alignItems: "center", fontFamily: fonts.ui, fontWeight: 800, fontSize: px(11), color: "#f3eee6" }}>
        <img src={images.logoLight} style={{ height: px(18), width: px(58), marginRight: px(6) }} />
        <div style={{ display: "flex" }}>· allocat.xyz</div>
      </div>

      {/* Stickers: margins only, never over text */}
      {sticker(images.star, { left: px(10), top: px(200), width: px(30), height: px(30) }, -8)}
      {sticker(images.star, { right: px(12), top: px(130), width: px(24), height: px(24) }, 12)}
      {sticker(images.coin, { left: px(2), top: px(596), width: px(40), height: px(40) }, -8)}
      {sticker(images.trophy, { right: px(4), top: px(596), width: px(38), height: px(38) }, 6)}
    </div>
  );
}
