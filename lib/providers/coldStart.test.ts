import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { refreshAfterFirstPull } from "./coldStart";

describe("refreshAfterFirstPull", () => {
  it("marks answers cached from the empty pre-sync database as stale", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    qc.setQueryData(["profile"], null);
    qc.setQueryData(["currentPeriod"], { month: 12, year: 2026, start: "2026-12-01" });
    await refreshAfterFirstPull(qc);
    expect(qc.getQueryState(["profile"])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(["currentPeriod"])?.isInvalidated).toBe(true);
  });
});
