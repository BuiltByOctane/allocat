import { describe, expect, it } from "vitest";
import { chunkCsv, chunkPages } from "./chunk";

describe("chunkPages", () => {
  it("puts pages that do not fit together into separate chunks", () => {
    expect(chunkPages(["a".repeat(30000), "b".repeat(30000)], 40000)).toHaveLength(2);
  });

  it("joins small pages into one chunk", () => {
    const out = chunkPages(["a".repeat(10000), "b".repeat(10000), "c".repeat(10000)], 40000);
    expect(out).toHaveLength(1);
  });

  it("splits one oversized page at a line break", () => {
    const page = Array.from({ length: 1000 }, () => "x".repeat(49)).join("\n");
    const out = chunkPages([page], 40000);
    expect(out.length).toBe(2);
    for (const c of out) expect(c.length).toBeLessThanOrEqual(40000);
    expect(out.join("\n")).toBe(page);
  });
});

describe("chunkCsv", () => {
  it("starts every chunk with the header row", () => {
    const header = "Date | Narration | Withdrawal | Deposit";
    const rows = Array.from({ length: 600 }, (_, i) => `01/12/2026 | Payment ${i} | 100 |`);
    const out = chunkCsv([header, ...rows].join("\n"), 10000);
    expect(out.length).toBeGreaterThan(1);
    for (const c of out) {
      expect(c.startsWith(`${header}\n`)).toBe(true);
      expect(c.length).toBeLessThanOrEqual(10000);
    }
    expect(out.flatMap((c) => c.split("\n").slice(1))).toEqual(rows);
  });
});
