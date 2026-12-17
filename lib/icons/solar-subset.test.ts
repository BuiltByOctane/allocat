import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error — plain .mjs helper shared with the build script
import { collectSolarNames } from "../../scripts/icons/collect.mjs";

const root = join(__dirname, "..", "..");

describe("solar icon subset", () => {
  it("contains every solar icon referenced in source (run `node scripts/icons/build-solar-subset.mjs`)", () => {
    const subset = JSON.parse(readFileSync(join(root, "lib/icons/solar-subset.json"), "utf8"));
    const used: string[] = collectSolarNames(root);
    const missing = used.filter((name) => !(name in subset.icons));
    expect(missing).toEqual([]);
  });
});
