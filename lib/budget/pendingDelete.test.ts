import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPendingDelete } from "@/lib/budget/pendingDelete";

describe("createPendingDelete", () => {
  let committed: string[];
  const make = () => createPendingDelete<string>((item) => committed.push(item));

  beforeEach(() => {
    vi.useFakeTimers();
    committed = [];
  });
  afterEach(() => vi.useRealTimers());

  it("commits once, five seconds after the delete", () => {
    make().start("a");
    vi.advanceTimersByTime(4999);
    expect(committed).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(committed).toEqual(["a"]);
    vi.advanceTimersByTime(60_000);
    expect(committed).toEqual(["a"]);
  });

  it("never commits an undone delete", () => {
    const pending = make();
    pending.start("a");
    expect(pending.undo()).toBe("a");
    expect(pending.undo()).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(committed).toEqual([]);
  });

  it("commits the first at once when a second starts, and gives the second its full time", () => {
    const pending = make();
    pending.start("a");
    vi.advanceTimersByTime(3000);
    pending.start("b");
    expect(committed).toEqual(["a"]);
    vi.advanceTimersByTime(4999);
    expect(committed).toEqual(["a"]);
    vi.advanceTimersByTime(1);
    expect(committed).toEqual(["a", "b"]);
  });

  it("flushes exactly once", () => {
    const pending = make();
    pending.start("a");
    pending.flush();
    pending.flush();
    vi.advanceTimersByTime(60_000);
    expect(committed).toEqual(["a"]);
  });
});
