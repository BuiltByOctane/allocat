import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { __resetPlanTokensForTests, openPlan, takePlanUse } from "./planTokens";
import { openBillDoc } from "./billDocs";

afterEach(() => {
  vi.useRealTimers();
  __resetPlanTokensForTests();
});

describe("plan tokens", () => {
  it("a fresh token allows 4 uses, then refuses", () => {
    const t = openPlan("u1");
    expect([1, 2, 3, 4].map(() => takePlanUse(t, "u1"))).toEqual([true, true, true, true]);
    expect(takePlanUse(t, "u1")).toBe(false);
  });

  it("refuses another user's token and a bill token", () => {
    expect(takePlanUse(openPlan("u1"), "u2")).toBe(false);
    expect(takePlanUse(openBillDoc("u1"), "u1")).toBe(false);
  });

  it("refuses an expired token", () => {
    vi.useFakeTimers();
    const t = openPlan("u1");
    vi.advanceTimersByTime(30 * 60_000 + 1);
    expect(takePlanUse(t, "u1")).toBe(false);
  });
});
