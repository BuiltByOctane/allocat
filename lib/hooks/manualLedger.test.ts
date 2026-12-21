import { describe, expect, it } from "vitest";
import { manualDedupeKey, manualOccurredAt } from "./manualLedger";

describe("manualOccurredAt", () => {
  const now = new Date("2026-12-21T09:30:00Z");

  it("uses now when no date is given", () => {
    expect(manualOccurredAt(undefined, now)).toBe(now.toISOString());
    expect(manualOccurredAt(null, now)).toBe(now.toISOString());
  });

  it("puts a date-only value at local noon so it stays on that day", () => {
    const iso = manualOccurredAt("2026-11-18", now);
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()]).toEqual([2026, 11, 18, 12]);
  });

  it("keeps a full ISO timestamp", () => {
    expect(manualOccurredAt("2026-11-18T05:00:00.000Z", now)).toBe("2026-11-18T05:00:00.000Z");
  });
});

describe("manualDedupeKey", () => {
  it("is manual_<uuid> without a group", () => {
    expect(manualDedupeKey(null, "u1")).toBe("manual_u1");
  });

  it("carries the write group", () => {
    expect(manualDedupeKey("g1", "u1")).toBe("manual_g1_u1");
  });
});
