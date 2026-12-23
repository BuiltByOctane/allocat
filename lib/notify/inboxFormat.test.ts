import { describe, expect, it } from "vitest";
import { calendarDaysAgo, groupByLabel, notificationGroup, notificationTime } from "./inboxFormat";

const now = new Date(2026, 11, 17, 15, 30).getTime();
const at = (d: number, h = 9, m = 5) => new Date(2026, 11, d, h, m).getTime();

describe("calendarDaysAgo", () => {
  it("counts calendar days, not 24h windows", () => {
    expect(calendarDaysAgo(at(17, 0, 1), now)).toBe(0);
    expect(calendarDaysAgo(at(16, 23, 59), now)).toBe(1);
    expect(calendarDaysAgo(at(10), now)).toBe(7);
  });
});

describe("notificationTime", () => {
  it("shows a clock time today", () => {
    expect(notificationTime(at(17), now, "en-US")).toMatch(/9:05/);
  });
  it("shows Yesterday, then a weekday within a week, then a date", () => {
    expect(notificationTime(at(16), now, "en-US")).toBe("Yesterday");
    expect(notificationTime(at(14), now, "en-US")).toBe("Mon");
    expect(notificationTime(at(1), now, "en-US")).toBe("Dec 1");
  });
});

describe("notificationGroup", () => {
  it("labels today, yesterday and older days", () => {
    expect(notificationGroup(at(17), now)).toBe("Today");
    expect(notificationGroup(at(16), now)).toBe("Yesterday");
    expect(notificationGroup(at(2), now, "en-US")).toBe("Dec 2, 2026");
  });
});

describe("groupByLabel", () => {
  it("keeps first-seen group order and row order", () => {
    const rows = ["a1", "b1", "a2", "c1"];
    expect(groupByLabel(rows, (r) => r[0])).toEqual([
      { label: "a", items: ["a1", "a2"] },
      { label: "b", items: ["b1"] },
      { label: "c", items: ["c1"] },
    ]);
  });
});
