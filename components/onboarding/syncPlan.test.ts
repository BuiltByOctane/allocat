import { describe, expect, it, vi } from "vitest";
import { syncPlanToDevice } from "./syncPlan";

describe("syncPlanToDevice", () => {
  it("pulls, warms the screens, then marks every cached answer stale", async () => {
    const order: string[] = [];
    const result = await syncPlanToDevice({
      pull: async () => void order.push("pull"),
      prefetch: async () => void order.push("prefetch"),
      refreshAll: async () => void order.push("refresh"),
      timeoutMs: 1000,
    });
    expect(result).toBe("ready");
    expect(order).toEqual(["pull", "prefetch", "refresh"]);
  });

  it("still marks every cached answer stale when the pull is too slow", async () => {
    vi.useFakeTimers();
    const refreshAll = vi.fn(async () => {});
    const p = syncPlanToDevice({
      pull: () => new Promise<void>(() => {}),
      prefetch: async () => {},
      refreshAll,
      timeoutMs: 500,
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(await p).toBe("timeout");
    expect(refreshAll).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("treats a failed pull as done and still refreshes", async () => {
    const refreshAll = vi.fn(async () => {});
    const result = await syncPlanToDevice({
      pull: async () => {
        throw new Error("offline");
      },
      prefetch: async () => {},
      refreshAll,
      timeoutMs: 1000,
    });
    expect(result).toBe("ready");
    expect(refreshAll).toHaveBeenCalledOnce();
  });
});
