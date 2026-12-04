"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { getWrapped } from "@/lib/actions/wrapped";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { readWrappedCache, writeWrappedCache } from "@/lib/wrapped/cache";
import type { GetWrappedResult } from "@/lib/wrapped/payload";
import { isInEntryWindow, WRAPPED_YEAR } from "@/lib/wrapped/window";

export const WRAPPED_KEY = ["wrapped", WRAPPED_YEAR] as const;

/**
 * The user's Wrapped payload. Not IDB-backed (server-computed, read-only), so
 * it has its own staleTime like What's new. The localStorage copy is seeded
 * after mount with `updatedAt: 0` so a reopen renders offline and still
 * refetches.
 */
export function useWrapped() {
  const qc = useQueryClient();
  useEffect(() => {
    if (qc.getQueryData(WRAPPED_KEY) !== undefined) return;
    const cached = readWrappedCache();
    if (cached) qc.setQueryData<GetWrappedResult>(WRAPPED_KEY, { ok: true, data: cached }, { updatedAt: 0 });
  }, [qc]);

  return useQuery<GetWrappedResult>({
    queryKey: WRAPPED_KEY,
    queryFn: async () => {
      const res = await getWrapped();
      if (res.ok) writeWrappedCache(res.data);
      return res;
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

/** Dashboard card / Profile row: launch flag on AND inside Dec 15 – Jan 15. */
export function useWrappedEntryVisible(): boolean {
  const flags = useAppFlags();
  return flags.wrapped_open && isInEntryWindow(new Date());
}
