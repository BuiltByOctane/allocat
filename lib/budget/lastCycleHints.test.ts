import { describe, expect, it } from "vitest";
import { lastCycleHints, type HintItem } from "@/lib/budget/lastCycleHints";

const row = (id: string, name: string, planned: number, actual = 0, over: Partial<HintItem> = {}): HintItem => ({
  id,
  name,
  category: "Wants",
  templateItemId: null,
  planned,
  actual,
  ...over,
});
const hints = (current: HintItem[], previous: HintItem[]) => lastCycleHints(current, previous, 75000);

describe("lastCycleHints", () => {
  it.each([
    ["overspent", 4000, 4650, { now: 4650 }],
    ["underspent", 2500, 1100, { now: 1100 }],
    ["under 10% off its plan", 7000, 6800, {}],
    ["under 0.5% of the budget", 500, 700, {}],
    ["exactly on both limits", 3750, 3375, { now: 3375 }],
    ["not planned but spent on", 0, 1000, { now: 1000 }],
    ["nothing logged", 4000, 0, {}],
  ])("%s", (_name, planned, actual, want) => {
    expect(hints([row("now", "Shopping", planned)], [row("then", "Shopping", planned, actual)])).toEqual(want);
  });

  it("follows a renamed item by its durable id", () => {
    const current = [row("now", "Clothes", 4000, 0, { templateItemId: "t1" })];
    expect(hints(current, [row("then", "Shopping", 4000, 4650, { templateItemId: "t1" })])).toEqual({ now: 4650 });
  });

  it("matches by name only inside the same category", () => {
    const previous = [row("then", "shopping ", 4000, 4650, { category: "Needs" })];
    expect(hints([row("now", "Shopping", 4000)], previous)).toEqual({});
    expect(hints([row("now", "Shopping", 4000, 0, { category: "needs" })], previous)).toEqual({ now: 4650 });
  });
});
