#!/usr/bin/env node
// Collects every "solar:<name>" literal in app/, components/ and lib/ and writes
// just those icons (from @iconify-json/solar) to lib/icons/solar-subset.json, so
// the app ships a few KB of icons that render offline with no network fetch.
// Run: node scripts/icons/build-solar-subset.mjs  (runs before dev and build)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { collectSolarNames } from "./collect.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const set = JSON.parse(readFileSync(join(root, "node_modules/@iconify-json/solar/icons.json"), "utf8"));

const names = collectSolarNames(root);
const icons = {};
const missing = [];
for (const name of names) {
  const alias = set.aliases?.[name];
  const icon = set.icons[name] ?? (alias && set.icons[alias.parent]);
  if (!icon) {
    missing.push(name);
    continue;
  }
  icons[name] = { body: icon.body, ...(icon.width ? { width: icon.width } : {}), ...(icon.height ? { height: icon.height } : {}) };
}

const out = { width: set.width ?? 24, height: set.height ?? 24, icons };
writeFileSync(join(root, "lib/icons/solar-subset.json"), JSON.stringify(out, null, 0) + "\n");
console.log(`solar subset: ${Object.keys(icons).length} icons`);
if (missing.length) {
  console.error(`unknown solar icons: ${missing.join(", ")}`);
  process.exit(1);
}
