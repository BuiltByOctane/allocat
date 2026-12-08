import { describe, expect, it } from "vitest";
import { festiveDay, festiveSubline } from "./season";

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);

describe("festiveDay", () => {
  it("names the big days", () => {
    expect(festiveDay(d(2026, 12, 24))).toBe("christmas-eve");
    expect(festiveDay(d(2026, 12, 25))).toBe("christmas");
    expect(festiveDay(d(2026, 12, 31))).toBe("new-years-eve");
    expect(festiveDay(d(2027, 1, 1))).toBe("new-year");
  });

  it("is null on ordinary days", () => {
    expect(festiveDay(d(2026, 12, 5))).toBeNull();
    expect(festiveDay(d(2026, 12, 26))).toBeNull();
    expect(festiveDay(d(2027, 1, 2))).toBeNull();
  });
});

describe("festiveSubline", () => {
  it("only overrides on a festive day", () => {
    expect(festiveSubline("christmas")).toMatch(/Merry Christmas/);
    expect(festiveSubline(null)).toBeNull();
  });
});
