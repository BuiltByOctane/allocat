import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions/wrapped", () => ({ getWrapped: vi.fn() }));

describe("wrappedQueryOptions", () => {
  it("runs even when the browser reports offline, so it can fail into the retry state", async () => {
    const { wrappedQueryOptions } = await import("@/lib/hooks/useWrapped");
    expect(wrappedQueryOptions().networkMode).toBe("always");
  });
});
