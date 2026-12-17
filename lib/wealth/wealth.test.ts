import { describe, expect, it } from "vitest";
import {
  buildHoldings,
  isLendOverdue,
  lendDueLabel,
  lendInitials,
  lendLeft,
  parseDay,
  sharePercent,
  sortLendsByDue,
  trendPath,
} from "./wealth";

describe("trendPath", () => {
  it("needs two points", () => {
    expect(trendPath([])).toBeNull();
    expect(trendPath([5])).toBeNull();
  });

  it("puts the max at the top and ends inset from the right", () => {
    const p = trendPath([0, 100], { width: 100, height: 50, top: 10, bottom: 10, right: 20 })!;
    expect(p.line.startsWith("M 0.0,40.0")).toBe(true);
    expect(p.end).toEqual({ x: 80, y: 10 });
    expect(p.area.endsWith("L 80.0,50 L 0,50 Z")).toBe(true);
  });

  it("draws a flat line mid-height when nothing changed", () => {
    const p = trendPath([7, 7, 7], { width: 100, height: 50, top: 10, bottom: 10, right: 0 })!;
    expect(p.end.y).toBe(25);
  });

  it("ignores non-finite values", () => {
    expect(trendPath([NaN, 3])).toBeNull();
  });
});

describe("buildHoldings", () => {
  it("folds goals into one row and sorts by value", () => {
    const { rows, total } = buildHoldings([
      { id: "a", value: 100 },
      { id: "g1", value: 150, is_goal: true },
      { id: "b", value: 500 },
      { id: "g2", value: 250, is_goal: true },
    ]);
    expect(total).toBe(1000);
    expect(rows.map((r) => (r.kind === "goals" ? `goals:${r.count}` : r.asset.id))).toEqual(["b", "goals:2", "a"]);
    expect(rows[1].share).toBeCloseTo(0.4);
  });

  it("has no goals row without goals and zero shares with no value", () => {
    const { rows } = buildHoldings([{ id: "a", value: 0 }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].share).toBe(0);
  });
});

describe("sharePercent", () => {
  it("never shows a tiny holding as 0%", () => {
    expect(sharePercent(0.001)).toBe(1);
    expect(sharePercent(0)).toBe(0);
    expect(sharePercent(0.274)).toBe(27);
  });
});

describe("lends", () => {
  const today = new Date(2026, 11, 24);
  const fmt = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;
  const base = { name: "Rahul", principal: 12000, totalPaid: 3000, isClosed: false };

  it("computes what is left", () => {
    expect(lendLeft(base)).toBe(9000);
    expect(lendLeft({ ...base, isClosed: true })).toBe(0);
    expect(lendLeft({ ...base, totalPaid: 20000 })).toBe(0);
  });

  it("labels due dates", () => {
    expect(lendDueLabel({ ...base, expectedPayoffDate: "2027-01-15" }, today, fmt)).toBe("Due 15/1");
    expect(lendDueLabel({ ...base, expectedPayoffDate: "2026-12-20" }, today, fmt)).toBe("Overdue since 20/12");
    expect(lendDueLabel({ ...base, expectedPayoffDate: "2026-12-24" }, today, fmt)).toBe("Due 24/12");
    expect(lendDueLabel(base, today, fmt)).toBe("No return date");
    expect(lendDueLabel({ ...base, isClosed: true, expectedPayoffDate: "2026-01-01" }, today, fmt)).toBe("Settled");
  });

  it("is never overdue once settled", () => {
    expect(isLendOverdue({ ...base, totalPaid: 12000, expectedPayoffDate: "2026-01-01" }, today)).toBe(false);
  });

  it("parses days and timestamps", () => {
    expect(parseDay("2026-03-04")?.getDate()).toBe(4);
    expect(parseDay("2026-03-04T10:00:00Z")?.getMonth()).toBe(2);
    expect(parseDay("nope")).toBeNull();
    expect(parseDay(null)).toBeNull();
  });

  it("makes initials", () => {
    expect(lendInitials("rahul kumar sharma")).toBe("RK");
    expect(lendInitials("  ")).toBe("?");
  });

  it("sorts by due date, undated last", () => {
    const sorted = sortLendsByDue([
      { ...base, name: "c" },
      { ...base, name: "b", expectedPayoffDate: "2027-02-01" },
      { ...base, name: "a", expectedPayoffDate: "2026-12-01" },
    ]);
    expect(sorted.map((l) => l.name)).toEqual(["a", "b", "c"]);
  });
});
