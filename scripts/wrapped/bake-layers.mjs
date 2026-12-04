#!/usr/bin/env node
/**
 * Bakes the Wrapped share-card art into PNG layers (1080×1920 each), because
 * next/og (Satori) cannot render SVG filters, masks or clip-paths. The route
 * and the in-app reveal stack them:
 *
 *   public/wrapped/layers/back.jpg   paper + creases + tucked envelope + envelope back/flap (opaque)
 *   public/wrapped/layers/card.png   the letter card (transparent around it)
 *   public/wrapped/layers/front.png  the envelope's front pocket (transparent)
 *   public/wrapped/layers/banner.jpg dashboard banner art, 1200×600 (paper + tilted envelope, letter peeking)
 *
 * Geometry mirrors docs/superpowers/specs/2026-12-04-allocat-wrapped-mockups/share-card.html
 * (360×640 artboard, rendered at deviceScaleFactor 3).
 *
 * Playwright is not a project dependency. Run from any folder that has it:
 *   PLAYWRIGHT_DIR=/path/with/node_modules node scripts/wrapped/bake-layers.mjs
 *   (optional: PLAYWRIGHT_CHROMIUM=/path/to/chrome, BAKE_ONLY=banner)
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const require = createRequire(path.join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "noop.js"));
const { chromium } = require("playwright");

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/wrapped/layers");
mkdirSync(OUT, { recursive: true });

const defs = `
<svg width="0" height="0" style="position:absolute"><defs>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 .1  0 0 0 0 .1  0 0 0 0 .05  0 0 0 -1.1 .62" result="g"/>
    <feComposite in="g" in2="SourceGraphic" operator="in"/>
  </filter>
  <filter id="mottle" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="3" seed="9" result="m"/>
    <feColorMatrix in="m" type="matrix" values="0 0 0 0 .25  0 0 0 0 .28  0 0 0 0 .12  0 0 0 1.1 -.45"/>
    <feComposite in2="SourceGraphic" operator="in"/>
  </filter>
  <filter id="specks" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="1" seed="21" result="s"/>
    <feColorMatrix in="s" type="matrix" values="0 0 0 0 .2  0 0 0 0 .18  0 0 0 0 .1  40 0 0 0 -29"/>
    <feComposite in2="SourceGraphic" operator="in"/>
  </filter>
</defs></svg>`;

const css = `
html,body{margin:0;background:transparent}
.a{width:360px;height:640px;position:relative;overflow:hidden}
.tex{position:absolute;inset:0;width:100%;height:100%}
.crease{position:absolute;left:0;right:0;height:3px;background:linear-gradient(#00000014,#ffffff30 45%,#0000001a);opacity:.9}
.vcrease{position:absolute;top:0;bottom:0;width:3px;opacity:.5;background:linear-gradient(90deg,#0000000f,#ffffff26 45%,#00000012)}
.card{position:absolute;left:58px;width:244px;top:122px;height:330px;background:#ede7e1;box-shadow:0 0 0 3px #fff,0 2px 6px rgba(0,0,0,.18);overflow:hidden}
`;

const paper = `
  <div style="position:absolute;inset:0;background:#a8b867"></div>
  <svg class="tex"><rect width="100%" height="100%" fill="#a8b867" filter="url(#mottle)"/></svg>
  <svg class="tex" style="mix-blend-mode:multiply;opacity:.2"><rect width="100%" height="100%" fill="#fff" filter="url(#grain)"/></svg>
  <svg class="tex" style="opacity:.55"><rect width="100%" height="100%" fill="#fff" filter="url(#specks)"/></svg>
  <div class="crease" style="top:148px"></div><div class="crease" style="top:318px"></div><div class="crease" style="top:486px"></div>
  <div class="vcrease" style="left:178px"></div>`;

const envelopeBack = `
  <svg viewBox="0 0 300 200" style="position:absolute;left:48px;top:300px;width:300px;height:200px;rotate:-7deg;overflow:visible">
    <rect width="300" height="200" fill="#7c1a1e" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
    <rect width="300" height="200" fill="#000" opacity=".12"/>
  </svg>
  <svg viewBox="0 0 300 400" style="position:absolute;left:30px;top:96px;width:300px;height:400px;overflow:visible">
    <path d="M4 182 L138 8 Q150 -4 162 8 L296 182 Z" fill="#8a1e22" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
    <rect y="180" width="300" height="220" fill="#7e1b1f" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
    <path d="M4 182 L138 8 Q150 -4 162 8 L296 182 Z" fill="#8a1e22"/>
    <rect width="300" height="400" fill="#fff" filter="url(#grain)" opacity=".22" style="mix-blend-mode:multiply"/>
  </svg>`;

const card = `
  <div class="card"><svg class="tex" style="mix-blend-mode:multiply;opacity:.35"><rect width="100%" height="100%" fill="#fff" filter="url(#grain)"/></svg></div>`;

const front = `
  <svg viewBox="0 0 300 220" style="position:absolute;left:30px;top:276px;width:300px;height:220px;overflow:visible">
    <defs>
      <linearGradient id="sideL" x1="0" x2="1"><stop offset="0" stop-color="#8f2024"/><stop offset="1" stop-color="#9b2428"/></linearGradient>
      <linearGradient id="sideR" x1="1" x2="0"><stop offset="0" stop-color="#8a1e22"/><stop offset="1" stop-color="#982327"/></linearGradient>
      <linearGradient id="bot" y1="0" y2="1"><stop offset="0" stop-color="#9e2529"/><stop offset="1" stop-color="#8c1f23"/></linearGradient>
      <clipPath id="pocket"><path d="M0 0 L134 104 Q150 114 166 104 L300 0 L300 220 L0 220 Z"/></clipPath>
    </defs>
    <path d="M0 0 L134 104 Q150 114 166 104 L300 0 L300 220 L0 220 Z" fill="url(#sideL)"/>
    <path d="M300 0 L166 104 Q150 114 134 104 L150 220 L300 220 Z" fill="url(#sideR)"/>
    <path d="M0 220 L128 128 Q150 112 172 128 L300 220 Z" fill="url(#bot)"/>
    <path d="M0 220 L128 128 Q150 112 172 128 L300 220" fill="none" stroke="#6e1518" stroke-width="1.2" opacity=".7"/>
    <path d="M0 0 L134 104 Q150 114 166 104 L300 0" fill="none" stroke="#b5383c" stroke-width="1.4" opacity=".8"/>
    <rect width="300" height="220" fill="#fff" filter="url(#grain)" opacity=".25" style="mix-blend-mode:multiply" clip-path="url(#pocket)"/>
  </svg>`;

// Dashboard banner (400×200 @3 = 1200×600): same paper, a smaller tilted
// envelope on the right with the letter peeking out. Text is DOM, not baked.
const MARK = "data:image/svg+xml;base64," + readFileSync(path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/wrapped/mark.svg")).toString("base64");
const bannerCss = `.b{width:400px;height:200px;position:relative;overflow:hidden}`;
const banner = `
  <div style="position:absolute;inset:0;background:#a8b867"></div>
  <svg class="tex"><rect width="100%" height="100%" fill="#a8b867" filter="url(#mottle)"/></svg>
  <svg class="tex" style="mix-blend-mode:multiply;opacity:.2"><rect width="100%" height="100%" fill="#fff" filter="url(#grain)"/></svg>
  <svg class="tex" style="opacity:.55"><rect width="100%" height="100%" fill="#fff" filter="url(#specks)"/></svg>
  <div class="crease" style="top:66px"></div><div class="crease" style="top:150px"></div><div class="vcrease" style="left:132px"></div>
  <svg viewBox="0 0 300 400" style="position:absolute;left:258px;top:8px;width:128px;height:171px;overflow:visible;rotate:-7deg">
    <rect x="18" y="200" width="300" height="200" fill="#7c1a1e" stroke="#fff" stroke-width="7" transform="rotate(7 160 300)"/>
    <path d="M4 182 L138 8 Q150 -4 162 8 L296 182 Z" fill="#8a1e22" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>
    <rect y="180" width="300" height="220" fill="#7e1b1f" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>
    <path d="M4 182 L138 8 Q150 -4 162 8 L296 182 Z" fill="#8a1e22"/>
    <rect x="28" y="40" width="244" height="300" fill="#ede7e1" stroke="#fff" stroke-width="6"/>
    <rect x="28" y="40" width="244" height="300" fill="#fff" filter="url(#grain)" opacity=".35" style="mix-blend-mode:multiply"/>
    <image href="${MARK}" x="128" y="62" width="44" height="46"/>
    <rect x="58" y="122" width="184" height="3" fill="#c7bcae"/>
    <rect x="58" y="142" width="96" height="14" rx="3" fill="#cfc6b8"/>
    <rect x="80" y="170" width="140" height="22" rx="4" fill="#c6ee4d"/>
    <g transform="translate(0 180)">
      <path d="M0 0 L134 104 Q150 114 166 104 L300 0 L300 220 L0 220 Z" fill="#932226"/>
      <path d="M0 220 L128 128 Q150 112 172 128 L300 220 Z" fill="#9e2529"/>
      <path d="M0 220 L128 128 Q150 112 172 128 L300 220" fill="none" stroke="#6e1518" stroke-width="1.5" opacity=".7"/>
      <path d="M0 0 L134 104 Q150 114 166 104 L300 0" fill="none" stroke="#b5383c" stroke-width="1.8" opacity=".8"/>
      <rect width="300" height="220" fill="#fff" filter="url(#grain)" opacity=".25" style="mix-blend-mode:multiply"/>
    </g>
  </svg>`;

const page = (body) => `<!doctype html><html><head><style>${css}</style></head><body>${defs}<div class="a">${body}</div></body></html>`;

// PLAYWRIGHT_CHROMIUM pins a cached browser when the playwright package is
// newer than the browsers on disk. BAKE_ONLY=banner skips the card layers.
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {},
);
const only = process.env.BAKE_ONLY;
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
const tab = await ctx.newPage();
for (const [name, body, transparent] of only === "banner" ? [] : [
  ["back", paper + envelopeBack, false],
  ["card", card, true],
  ["front", front, true],
]) {
  await tab.setContent(page(body));
  // The opaque base ships as JPEG (≈300 KB vs ≈2 MB of grain as PNG).
  await tab.locator(".a").screenshot(
    transparent
      ? { path: path.join(OUT, `${name}.png`), omitBackground: true }
      : { path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 82 },
  );
  console.log("baked", name);
}
{
  const bctx = await browser.newContext({ viewport: { width: 400, height: 200 }, deviceScaleFactor: 3 });
  const btab = await bctx.newPage();
  await btab.setContent(`<!doctype html><html><head><style>${css}${bannerCss}</style></head><body>${defs}<div class="b">${banner}</div></body></html>`);
  await btab.locator(".b").screenshot({ path: path.join(OUT, "banner.jpg"), type: "jpeg", quality: 84 });
  console.log("baked banner");
}
await browser.close();
