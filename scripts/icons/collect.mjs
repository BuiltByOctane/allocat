import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DIRS = ["app", "components", "lib"];
const EXT = /\.(tsx?|mjs|js)$/;
const NAME = /["'`]solar:([a-z0-9-]+)["'`]/g;

/** Sorted unique Solar icon names (without the "solar:" prefix) used in source. */
export function collectSolarNames(root) {
  const names = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules" || entry.startsWith(".")) continue;
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (EXT.test(entry) && !entry.endsWith(".test.ts")) {
        for (const m of readFileSync(path, "utf8").matchAll(NAME)) names.add(m[1]);
      }
    }
  };
  for (const d of DIRS) walk(join(root, d));
  return [...names].sort();
}
