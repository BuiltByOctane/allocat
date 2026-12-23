import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { noEmDash } from "./noEmDash";

const root = join(__dirname, "..", "..");
const EM = "\u2014";

describe("noEmDash", () => {
  it("turns spaced and bare em dashes into commas", () => {
    expect(noEmDash(`Rent is due ${EM} pay it first.`)).toBe("Rent is due, pay it first.");
    expect(noEmDash(`budget${EM}spending`)).toBe("budget, spending");
    expect(noEmDash("no dash here")).toBe("no dash here");
  });
});

describe("source has no em dashes", () => {
  it("keeps app/, components/, lib/, scripts/ and the Android sources free of em dashes (use \\u2014 in code that must match one)", () => {
    const dirs = ["app", "components", "lib", "scripts", "android/app/src/main"];
    const ext = /\.(tsx?|mjs|js|css|java|xml|json)$/;
    const skip = new Set(["node_modules", ".next", "build"]);
    const hits: string[] = [];
    const walk = (dir: string) => {
      let entries: string[];
      try {
        entries = readdirSync(dir);
      } catch {
        return;
      }
      for (const entry of entries) {
        if (skip.has(entry) || entry.startsWith(".")) continue;
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (ext.test(entry)) {
          const lines = readFileSync(path, "utf8").split("\n");
          lines.forEach((line, i) => {
            if (line.includes(EM) || line.includes("&" + "mdash;")) hits.push(`${relative(root, path)}:${i + 1}`);
          });
        }
      }
    };
    for (const d of dirs) walk(join(root, d));
    expect(hits).toEqual([]);
  });
});
