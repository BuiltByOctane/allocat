#!/usr/bin/env node
/**
 * Bakes the Wrapped share-card background into a 1080×1920 JPEG, because
 * next/og (Satori) cannot cover-fit or filter images reliably. The route and
 * the in-app reveal draw everything else (text, tiles, coins) on top:
 *
 *   public/wrapped/layers/back.jpg   the dashboard banner's dark-green texture, cover-fitted
 *
 * Rendered on the 360×640 artboard at deviceScaleFactor 3.
 *
 * Playwright is not a project dependency. Run from any folder that has it:
 *   PLAYWRIGHT_DIR=/path/with/node_modules node scripts/wrapped/bake-layers.mjs
 *   (optional: PLAYWRIGHT_CHROMIUM=/path/to/chrome when the package outpaces cached browsers)
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const require = createRequire(path.join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "noop.js"));
const { chromium } = require("playwright");

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/wrapped/layers");
mkdirSync(OUT, { recursive: true });


const css = `
html,body{margin:0;background:transparent}
.a{width:360px;height:640px;position:relative;overflow:hidden}
`;

// Background: the same dark-green texture as the dashboard banner
// (public/wrapped/banner-bg.jpg), cover-fitted to the portrait card.
const BG = "data:image/jpeg;base64," + readFileSync(path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/wrapped/banner-bg.jpg")).toString("base64");
const paper = `
  <div style="position:absolute;inset:0;background:#12301c url('${BG}') center / cover no-repeat"></div>`;




const page = (body) => `<!doctype html><html><head><style>${css}</style></head><body><div class="a">${body}</div></body></html>`;

// PLAYWRIGHT_CHROMIUM pins a cached browser when the playwright package is
// newer than the browsers on disk.
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {},
);
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
const tab = await ctx.newPage();
for (const [name, body, transparent] of [["back", paper, false]]) {
  await tab.setContent(page(body));
  // The opaque base ships as JPEG (≈300 KB vs ≈2 MB of grain as PNG).
  await tab.locator(".a").screenshot(
    transparent
      ? { path: path.join(OUT, `${name}.png`), omitBackground: true }
      : { path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 82 },
  );
  console.log("baked", name);
}
await browser.close();
