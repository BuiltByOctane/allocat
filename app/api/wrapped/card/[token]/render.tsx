import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { coinFor } from "@/lib/wrapped/card-token";
import { parseStats } from "@/lib/wrapped/format";
import { PERSONA_IDS, personaCopy, pickPersona, type PersonaId } from "@/lib/wrapped/persona";
import { cardBlocks } from "@/lib/wrapped/slides";
import { CardArt } from "@/components/wrapped/CardArt";

/**
 * Renders the 1080×1920 Wrapped share image. Pure: stats + persona id in,
 * PNG response out (the route does auth-free token lookup around it).
 * The card carries only percentages, counts and a persona — never an amount.
 * Layout mirrors docs/superpowers/specs/2026-12-04-allocat-wrapped-mockups/share-card.html
 * at ×3; the paper/envelope art is pre-baked (scripts/wrapped/bake-layers.mjs).
 */
const S = 3; // mockup px → output px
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

export async function renderCard(rawStats: unknown, personaId: string, now: Date): Promise<ImageResponse> {
  const stats = parseStats(rawStats);
  const persona = PERSONA_IDS.includes(personaId as PersonaId)
    ? personaCopy(personaId as PersonaId, stats, now)
    : pickPersona(stats, now);
  const card = cardBlocks(stats);
  const a = await loadAssets();
  const [back, cardImg, front, logo, logoLight, star, trophy, coin, heroIcon] = await Promise.all([
    a.img("wrapped/layers/back.jpg"),
    a.img("wrapped/layers/card.png"),
    a.img("wrapped/layers/front.png"),
    a.img("wrapped/logo.svg"),
    a.img("wrapped/logo-white.svg"),
    a.img("wrapped/3d/star.png"),
    a.img("wrapped/3d/trophy.png"),
    a.img(coinFor(stats.currency).slice(1)),
    a.img(card.hero?.kind === "spends" ? "wrapped/3d/tick.png" : "wrapped/3d/clock.png"),
  ]);

  return new ImageResponse(
    (
      <CardArt
        persona={persona}
        card={card}
        scale={S}
        images={{ back, card: cardImg, front, logo, logoLight, star, trophy, coin, heroIcon }}
        fonts={{ serif: "Fraunces", sans: "Archivo Black", script: "Instrument Serif", ui: "Inter Tight" }}
      />
    ),
    {
      width: 360 * S,
      height: 640 * S,
      fonts: a.fonts,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable" },
    },
  );
}
