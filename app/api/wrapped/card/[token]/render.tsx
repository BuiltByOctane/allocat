import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { coinFor } from "@/lib/wrapped/card-token";
import { parseStats } from "@/lib/wrapped/format";
import { PERSONA_IDS, personaCopy, pickPersona, type PersonaId } from "@/lib/wrapped/persona";
import { cardBlocks, type CardStat } from "@/lib/wrapped/slides";

/**
 * Renders the 1080×1920 Wrapped share image. Pure: stats + persona id in,
 * PNG response out (the route does auth-free token lookup around it).
 * The card carries only percentages, counts and a persona — never an amount.
 * Layout mirrors docs/superpowers/specs/2026-12-04-allocat-wrapped-mockups/share-card.html
 * at ×3; the paper/envelope art is pre-baked (scripts/wrapped/bake-layers.mjs).
 */
const S = 3; // mockup px → output px
const INK = "#141210";
const PAPER = "#f3eee6";
const LIME = "#c6ee4d";
const ROOT = process.cwd();
const FONT_DIR = path.join(ROOT, "app/api/wrapped/card/[token]/fonts");

let assetCache: Promise<Assets> | null = null;
interface Assets {
  fonts: { name: string; data: Buffer; weight: 400 | 600 | 800 | 900; style: "normal" | "italic" }[];
  img: (rel: string) => Promise<string>;
}

function loadAssets(): Promise<Assets> {
  if (assetCache) return assetCache;
  const imgs = new Map<string, Promise<string>>();
  const img = (rel: string) => {
    let p = imgs.get(rel);
    if (!p) {
      const mime = rel.endsWith(".svg") ? "image/svg+xml" : rel.endsWith(".jpg") ? "image/jpeg" : "image/png";
      p = readFile(path.join(ROOT, "public", rel)).then((b) => `data:${mime};base64,${b.toString("base64")}`);
      imgs.set(rel, p);
    }
    return p;
  };
  const font = (file: string) => readFile(path.join(FONT_DIR, file));
  assetCache = Promise.all([
    font("Fraunces-Black.ttf"),
    font("Fraunces-SemiBold.ttf"),
    font("ArchivoBlack-Regular.ttf"),
    font("InstrumentSerif-Italic.ttf"),
    font("InterTight-SemiBold.ttf"),
    font("InterTight-ExtraBold.ttf"),
  ]).then(([fb, fs, ab, is, it6, it8]) => ({
    fonts: [
      { name: "Fraunces", data: fb, weight: 900, style: "normal" },
      { name: "Fraunces", data: fs, weight: 600, style: "normal" },
      { name: "Archivo Black", data: ab, weight: 400, style: "normal" },
      { name: "Instrument Serif", data: is, weight: 400, style: "italic" },
      { name: "Inter Tight", data: it6, weight: 600, style: "normal" },
      { name: "Inter Tight", data: it8, weight: 800, style: "normal" },
    ],
    img,
  }));
  assetCache.catch(() => (assetCache = null));
  return assetCache;
}

const px = (n: number) => n * S;

/** Stamp / postmark / address label per stat, centred for 1–3 items. */
const CENTRES: Record<number, number[]> = { 1: [180], 2: [128, 232], 3: [86, 181, 272] };

function StatPiece({ stat, cx }: { stat: CardStat; cx: number }) {
  const value = (
    <div style={{ fontFamily: "Archivo Black", fontSize: px(stat.kind === "net_worth" ? 20 : 24), letterSpacing: px(-1), lineHeight: 1 }}>
      {stat.value}
    </div>
  );
  const label = (
    <div style={{ fontFamily: "Inter Tight", fontWeight: 800, fontSize: px(10.5), lineHeight: 1.1, marginTop: px(3), textAlign: "center", display: "flex", justifyContent: "center" }}>
      {stat.label}
    </div>
  );
  if (stat.kind === "on_plan") {
    const w = 84;
    return (
      <div style={{ position: "absolute", left: px(cx - w / 2), top: px(392), width: px(w), height: px(96), background: "#f6f1e8", padding: px(6), transform: "rotate(-6deg)", display: "flex", border: `${px(2)}px dashed #d8cfbf`, boxShadow: `0 ${px(2)}px ${px(4)}px rgba(0,0,0,.3)` }}>
        <div style={{ flex: 1, background: "#e9dcae", border: `${px(1.5)}px solid #1d1d1d`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: px(4) }}>
          {value}
          {label}
        </div>
      </div>
    );
  }
  if (stat.kind === "debt") {
    const d = 90;
    return (
      <div style={{ position: "absolute", left: px(cx - d / 2), top: px(402), width: px(d), height: px(d), borderRadius: px(d), background: PAPER, border: `${px(2)}px solid #1d1d1d`, display: "flex", alignItems: "center", justifyContent: "center", transform: "rotate(9deg)", boxShadow: `0 ${px(3)}px ${px(6)}px rgba(0,0,0,.3)` }}>
        <div style={{ width: px(d - 12), height: px(d - 12), borderRadius: px(d), border: `${px(1.5)}px solid #1d1d1d`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          {value}
          {label}
        </div>
      </div>
    );
  }
  const w = 86;
  return (
    <div style={{ position: "absolute", left: px(cx - w / 2), top: px(410), width: px(w), background: PAPER, borderRadius: px(6), border: `${px(1.5)}px solid #1d1d1d`, boxShadow: `${px(3)}px ${px(3)}px 0 rgba(0,0,0,.25)`, padding: `${px(7)}px ${px(6)}px`, display: "flex", flexDirection: "column", alignItems: "center", transform: "rotate(-4deg)" }}>
      {value}
      {label}
    </div>
  );
}

function Tag({ text, left, right, top, rotate, pill }: { text: string[]; left?: number; right?: number; top: number; rotate: number; pill?: boolean }) {
  return (
    <div style={{ position: "absolute", ...(left !== undefined ? { left: px(left) } : { right: px(right!) }), top: px(top), transform: `rotate(${rotate}deg)`, background: pill ? "#e9dcae" : PAPER, borderRadius: pill ? px(40) : px(9), border: `${px(1.5)}px solid #1d1d1d`, boxShadow: `${px(3)}px ${px(3)}px 0 rgba(0,0,0,.18)`, padding: `${px(7)}px ${px(13)}px`, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Inter Tight", fontWeight: 800, fontSize: px(15), lineHeight: 1, letterSpacing: px(-0.4), color: INK }}>
      {text.map((t) => (
        <div key={t} style={{ display: "flex" }}>{t}</div>
      ))}
    </div>
  );
}

export async function renderCard(rawStats: unknown, personaId: string, now: Date): Promise<ImageResponse> {
  const stats = parseStats(rawStats);
  const persona = PERSONA_IDS.includes(personaId as PersonaId)
    ? personaCopy(personaId as PersonaId, stats, now)
    : pickPersona(stats, now);
  const card = cardBlocks(stats);
  const a = await loadAssets();
  const [back, cardImg, front, logo, star, trophy, coin, heroIcon] = await Promise.all([
    a.img("wrapped/layers/back.jpg"),
    a.img("wrapped/layers/card.png"),
    a.img("wrapped/layers/front.png"),
    a.img("wrapped/logo.svg"),
    a.img("wrapped/3d/star.png"),
    a.img("wrapped/3d/trophy.png"),
    a.img(coinFor(stats.currency).slice(1)),
    a.img(card.hero?.kind === "spends" ? "wrapped/3d/tick.png" : "wrapped/3d/clock.png"),
  ]);
  const centres = CENTRES[card.stats.length] ?? [];
  const line2Size = persona.line2.length > 9 ? 34 : 44;
  const full = { position: "absolute" as const, left: 0, top: 0, width: px(360), height: px(640) };

  return new ImageResponse(
    (
      <div style={{ width: px(360), height: px(640), display: "flex", position: "relative", color: INK }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={back} style={full} />
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={cardImg} style={full} />

        {/* Letter content */}
        <div style={{ position: "absolute", left: px(58), top: px(122), width: px(244), display: "flex", flexDirection: "column", alignItems: "center", paddingTop: px(16) }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={logo} style={{ height: px(20), width: px(64) }} />
          <div style={{ width: px(208), borderTop: `${px(2)}px dashed #c7bcae`, marginTop: px(6), marginBottom: px(6) }} />
          <div style={{ alignSelf: "flex-start", marginLeft: px(18), fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: px(19) }}>dear you,</div>
          <div style={{ fontFamily: "Inter Tight", fontWeight: 800, fontSize: px(12), marginTop: px(2) }}>in 2026 you were</div>
          <div style={{ fontFamily: "Fraunces", fontWeight: 600, fontSize: px(28), letterSpacing: px(-1.1), lineHeight: 0.85, marginTop: px(6) }}>{persona.line1}</div>
          <div style={{ display: "flex", position: "relative", marginTop: px(2) }}>
            <div style={{ position: "absolute", left: px(-6), right: px(-6), bottom: px(4), height: px(line2Size * 0.4), background: LIME }} />
            <div style={{ fontFamily: "Archivo Black", fontSize: px(line2Size), letterSpacing: px(-line2Size * 0.055), lineHeight: 0.9 }}>{persona.line2}</div>
          </div>
          <div style={{ fontFamily: "Inter Tight", fontWeight: 600, fontSize: px(11), color: "#555", marginTop: px(4) }}>{persona.proof}</div>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={front} style={full} />

        <Tag text={["my 2026,", "wrapped"]} left={14} top={16} rotate={-6} />
        <Tag text={["you've got", "mail!"]} right={12} top={20} rotate={7} pill />

        {card.stats.map((s, i) => (
          <StatPiece key={s.kind} stat={s} cx={centres[i]} />
        ))}

        {card.hero && (
          <div style={{ position: "absolute", left: px(38), width: px(284), top: px(504), background: PAPER, transform: "rotate(-2deg)", padding: `${px(7)}px ${px(14)}px`, display: "flex", alignItems: "center", justifyContent: "center", border: `${px(3)}px solid #fff`, boxShadow: `0 ${px(4)}px ${px(10)}px rgba(0,0,0,.22)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={heroIcon} style={{ width: px(58), height: px(58), marginRight: px(12) }} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", position: "relative" }}>
                <div style={{ position: "absolute", left: px(-4), right: px(-6), bottom: px(4), height: px(22), background: LIME }} />
                <div style={{ fontFamily: "Archivo Black", fontSize: px(card.hero.value.length > 8 ? 40 : 50), letterSpacing: px(-3), lineHeight: 0.9 }}>{card.hero.value}</div>
              </div>
              <div style={{ fontFamily: "Inter Tight", fontWeight: 800, fontSize: px(12.5), lineHeight: 1.2, marginTop: px(4), maxWidth: px(180) }}>{card.hero.label}</div>
            </div>
          </div>
        )}

        <div style={{ position: "absolute", left: 0, width: px(360), bottom: px(8), display: "flex", justifyContent: "center", alignItems: "center", fontFamily: "Inter Tight", fontWeight: 800, fontSize: px(11) }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={logo} style={{ height: px(18), width: px(58), marginRight: px(6) }} />
          · allocat.xyz
        </div>

        {/* Stickers: margins only, never over text */}
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={star} style={{ position: "absolute", left: px(10), top: px(200), width: px(30), height: px(30), transform: "rotate(-8deg)" }} />
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={star} style={{ position: "absolute", right: px(12), top: px(130), width: px(24), height: px(24), transform: "rotate(12deg)" }} />
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={coin} style={{ position: "absolute", left: px(2), top: px(596), width: px(40), height: px(40), transform: "rotate(-8deg)" }} />
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={trophy} style={{ position: "absolute", right: px(4), top: px(596), width: px(38), height: px(38), transform: "rotate(6deg)" }} />
      </div>
    ),
    {
      width: px(360),
      height: px(640),
      fonts: a.fonts,
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
    },
  );
}
