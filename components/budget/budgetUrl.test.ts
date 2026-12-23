import { afterEach, describe, expect, it, vi } from "vitest";
import { BUDGET_PATH, budgetCategoryHref, budgetCycleHref, showBudgetUrl } from "./budgetUrl";

describe("budgetCycleHref", () => {
  it("is an absolute /budget URL, never relative to whatever route is current", () => {
    expect(budgetCycleHref(11, 2026)).toBe("/budget?month=11&year=2026");
    expect(budgetCycleHref(1, 2027).startsWith(`${BUDGET_PATH}?`)).toBe(true);
  });
});

describe("budgetCategoryHref", () => {
  it("keeps the viewed cycle and sets the category", () => {
    expect(budgetCategoryHref("month=11&year=2026", "cat-1")).toBe("/budget?month=11&year=2026&category=cat-1");
  });

  it("replaces an earlier category", () => {
    expect(budgetCategoryHref("category=old&month=10&year=2026", "new")).toBe(
      "/budget?category=new&month=10&year=2026",
    );
  });

  it("stays on /budget even when the URL is still another tab's (TabHost paints before the route commits)", () => {
    // The params of /chat or /dashboard are carried over as-is; the path is always /budget.
    expect(budgetCategoryHref("", "c")).toBe("/budget?category=c");
  });
});

describe("showBudgetUrl", () => {
  const pushState = vi.fn();
  const replaceState = vi.fn();

  afterEach(() => {
    vi.unstubAllGlobals();
    pushState.mockReset();
    replaceState.mockReset();
  });

  it("pushes through window.history (no router round trip) by default", () => {
    vi.stubGlobal("window", { history: { pushState, replaceState } });
    showBudgetUrl("/budget?month=11&year=2026");
    expect(pushState).toHaveBeenCalledWith(null, "", "/budget?month=11&year=2026");
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("replaces when asked", () => {
    vi.stubGlobal("window", { history: { pushState, replaceState } });
    showBudgetUrl("/budget?month=10&year=2026", "replace");
    expect(replaceState).toHaveBeenCalledWith(null, "", "/budget?month=10&year=2026");
    expect(pushState).not.toHaveBeenCalled();
  });
});
