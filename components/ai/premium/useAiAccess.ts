"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { PremiumState } from "@/lib/ai/access";

export const AI_ACCESS_KEY = ["ai-access"] as const;

async function fetchAccess(): Promise<PremiumState> {
  const res = await fetch("/api/ai/access", { cache: "no-store" });
  if (!res.ok) throw new Error(`access ${res.status}`);
  return (await res.json()) as PremiumState;
}

/** Premium state, credits and free tries; refetched on focus and after any AI request. */
export function useAiAccess() {
  return useQuery({ queryKey: AI_ACCESS_KEY, queryFn: fetchAccess, staleTime: 30_000, refetchOnWindowFocus: true });
}

/** Call after an AI request (or a 402) so the card badges catch up. */
export function useRefreshAiAccess() {
  const qc = useQueryClient();
  return useCallback(() => void qc.invalidateQueries({ queryKey: AI_ACCESS_KEY }), [qc]);
}
