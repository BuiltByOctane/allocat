import { describe, expect, it } from "vitest";
import { tickTimes } from "@/lib/wrapped/sfx-timing";

describe("tickTimes", () => {
  it("spreads n ticks across the count-up, slowing down like the number", () => {
    const t = tickTimes(1.3, 10);
    expect(t).toHaveLength(10);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeLessThanOrEqual(1.3);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1]);
    // ease-out: later gaps are longer than early ones
    expect(t[9] - t[8]).toBeGreaterThan(t[1] - t[0]);
  });
  it("caps ticks for big numbers and gives small numbers one tick each", () => {
    expect(tickTimes(1.3, 206, 14)).toHaveLength(14);
    expect(tickTimes(1.3, 3, 14)).toHaveLength(3);
    expect(tickTimes(1.3, 0, 14)).toEqual([]);
  });
});
