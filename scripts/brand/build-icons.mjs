#!/usr/bin/env node
// Renders every app icon, favicon, splash image and the Android notification
// vector from the brand SVG master in public/brand/ (copied from
// allocat-marketing/logo/svg). Run: node scripts/brand/build-icons.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const brand = (f) => readFileSync(join(root, "public/brand", f), "utf8");
const INK = "#000000";

// Inner content of the mark SVG (defs + <g id="mark">…</g>), viewBox 227×240.
const markSvg = brand("allocat-mark.svg");
const markInner = markSvg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<title>.*?<\/title>/, "");
const MARK_W = 227;
const MARK_H = 240;

const lockupSvg = brand("allocat-logo-horizontal-white.svg");

/** Squircle path from the dark icon master, 1024 space. */
const squirclePath = brand("allocat-icon-dark.svg").match(/<path id="bg" d="([^"]+)"/)[1];

/**
 * Compose a 1024×1024 icon: background shape + white mark.
 * @param {"squircle"|"square"|"circle"|"none"} shape
 * @param {number} markWidth fraction of the canvas the mark spans
 */
function iconSvg(shape, markWidth) {
  const w = 1024 * markWidth;
  const s = w / MARK_W;
  const h = MARK_H * s;
  const x = (1024 - w) / 2;
  const y = (1024 - h) / 2;
  const bg =
    shape === "squircle" ? `<path d="${squirclePath}" fill="${INK}"/>`
    : shape === "square" ? `<rect width="1024" height="1024" fill="${INK}"/>`
    : shape === "circle" ? `<circle cx="512" cy="512" r="512" fill="${INK}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">${bg}<g transform="translate(${x} ${y}) scale(${s})" fill="#FFFFFF" color="#FFFFFF">${markInner}</g></svg>`;
}

async function png(svg, size, out, { width, height } = {}) {
  const w = width ?? size;
  const h = height ?? size;
  const file = join(root, out);
  mkdirSync(dirname(file), { recursive: true });
  const vb = Number(svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/).slice(1).reduce((a, b) => Math.max(a, b), 0));
  // Rasterise at 2× the target, then downsample, for clean edges.
  await sharp(Buffer.from(svg), { density: Math.min(2400, 72 * Math.max(1, (Math.max(w, h) / vb) * 2)), limitInputPixels: false })
    .resize(w, h, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(file);
  return file;
}

/** Wide splash: black canvas, white horizontal lockup centred at 60% width. */
function wideSplashSvg(w, h) {
  const lw = w * 0.6;
  const lh = (lw * 180) / 579;
  const inner = lockupSvg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<title>.*?<\/title>/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${INK}"/><g transform="translate(${(w - lw) / 2} ${(h - lh) / 2}) scale(${lw / 579})" fill="#FFFFFF" color="#FFFFFF">${inner}</g></svg>`;
}

/** ICO with embedded PNGs (Vista+ format). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.data)]);
}

const SQUIRCLE = iconSvg("squircle", 0.6875); // matches the marketing icon master
const FULL = iconSvg("square", 0.6); // iOS / maskable: OS applies its own mask
const MASKABLE = iconSvg("square", 0.5); // keep the cat inside the 80% safe zone
const ROUND = iconSvg("circle", 0.56);
const FOREGROUND = iconSvg("none", 0.42); // adaptive foreground: 66/108 safe zone
const SPLASH_MARK = iconSvg("none", 0.62);
const SPLASH_V31 = iconSvg("none", 0.44); // Android 12 crops to a circle of 2/3

const jobs = [];
const add = (svg, size, out, opts) => jobs.push(() => png(svg, size, out, opts));

// PWA / web
add(SQUIRCLE, 192, "public/icon-192x192.png");
add(SQUIRCLE, 512, "public/icon-512x512.png");
add(MASKABLE, 512, "public/icon-maskable-512x512.png");
add(FULL, 180, "public/apple-touch-icon.png");
for (const f of readdirSync(join(root, "public/ios"))) {
  const size = Number(f.replace(".png", ""));
  if (size) add(FULL, size, `public/ios/${f}`);
}
for (const size of [48, 72, 96, 144, 192, 512]) add(SQUIRCLE, size, `public/android/launchericon-${size}x${size}.png`);

// Windows tiles
for (const f of readdirSync(join(root, "public/windows"))) {
  const meta = await sharp(join(root, "public/windows", f)).metadata();
  const svg = f.startsWith("SplashScreen") ? wideSplashSvg(meta.width, meta.height)
    : f.includes("unplated") ? iconSvg("none", 0.8)
    : FULL;
  add(svg, meta.width, `public/windows/${f}`, { width: meta.width, height: meta.height });
}

// Android launcher (legacy + adaptive foreground) and splash
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const res = "android/app/src/main/res";
for (const [d, k] of Object.entries(densities)) {
  add(SQUIRCLE, 48 * k, `${res}/mipmap-${d}/ic_launcher.png`);
  add(ROUND, 48 * k, `${res}/mipmap-${d}/ic_launcher_round.png`);
  add(FOREGROUND, 108 * k, `${res}/mipmap-${d}/ic_launcher_foreground.png`);
}
add(SPLASH_MARK, 1080, `${res}/drawable/splash_icon.png`);
add(SPLASH_V31, 1080, `${res}/drawable/splash_icon_v31.png`);

for (const job of jobs) await job();

// favicon.ico (16/32/48)
const favs = [];
for (const size of [16, 32, 48]) {
  const data = await sharp(Buffer.from(SQUIRCLE), { density: 72 }).resize(size, size).png().toBuffer();
  favs.push({ size, data });
}
writeFileSync(join(root, "app/favicon.ico"), ico(favs));

// Android notification small icon: the mark as a white vector silhouette.
const paths = [...markSvg.matchAll(/<path id="(cat|tail|seg-[a-z]+)" d="([^"]+)"/g)];
const groupTransform = markSvg.match(/<g id="mark"[^>]*transform="([^"]+)"/)?.[1] ?? "";
if (groupTransform) console.warn("mark group has a transform; vector may need adjusting:", groupTransform);
const vector = `<?xml version="1.0" encoding="utf-8"?>
<!-- Notification status-bar icon: the AlloCat cat mark as a white silhouette.
     Generated by scripts/brand/build-icons.mjs from public/brand/allocat-mark.svg.
     Android alpha-masks small icons, so this must stay a solid shape. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="${MARK_H}"
    android:viewportHeight="${MARK_H}">
    <group android:translateX="${(MARK_H - MARK_W) / 2}">
${paths.map(([, , d]) => `        <path android:fillColor="#FFFFFFFF" android:pathData="${d.trim()}" />`).join("\n")}
    </group>
</vector>
`;
writeFileSync(join(root, res, "drawable/ic_notification.xml"), vector);

// Open Graph card (1200×630) and the inline-SVG module React components use.
await png(wideSplashSvg(1200, 630), 1200, "public/brand/og.png", { width: 1200, height: 630 });
const inner = (f) => brand(f).replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<title>.*?<\/title>/, "").replace(/\s+/g, " ").trim();
const HEAD = "// Generated by scripts/brand/build-icons.mjs from public/brand/*.svg. Do not edit.\n";
for (const [name, file, vb] of [
  ["mark", "allocat-mark.svg", "0 0 227 240"],
  ["wordmark", "allocat-wordmark.svg", "0 0 395 145"],
  ["lockup", "allocat-logo-horizontal.svg", "0 0 579 180"],
]) {
  writeFileSync(
    join(root, `components/brand/svg-${name}.ts`),
    `${HEAD}export const VIEWBOX = "${vb}";\nexport const INNER = ${JSON.stringify(inner(file))};\n`,
  );
}

console.log(`wrote ${jobs.length} PNGs, favicon.ico, ic_notification.xml`);
