"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { track } from "@/lib/analytics/client";
import type { PremiumState } from "@/lib/ai/access";
import {
  buyPack,
  buyPlan,
  loadPacks,
  loadPlans,
  restorePurchases,
  type PurchaseResult,
} from "@/lib/native/billing";
import type { PackOffer, PlanOffer } from "@/lib/premium/offers";
import { AI_ACCESS_KEY } from "./useAiAccess";

export function usePlans(access: PremiumState, enabled: boolean) {
  return useQuery({
    queryKey: ["premium-plans", access.userId, access.founder],
    queryFn: () => loadPlans(access.userId, access.founder),
    enabled,
    retry: 1,
    staleTime: 5 * 60_000,
  });
}

export function usePacks(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["premium-packs", userId],
    queryFn: () => loadPacks(userId),
    enabled,
    retry: 1,
    staleTime: 5 * 60_000,
  });
}

export interface PurchaseMessage {
  tone: "ok" | "error";
  text: string;
}

const PENDING = "Your payment is still going through. This updates by itself once Google confirms it.";
const PAID_NOT_SYNCED = "Payment received. It can take a few minutes to show up here.";

const OTHER_ACCOUNT =
  "The subscription on this Google account belongs to another AlloCat account. Sign in with that account to use Premium.";

type SyncedState = PremiumState & { otherAccount: boolean };

/** Runs one purchase at a time, then reads the new state from our server. */
export function usePurchase(userId: string) {
  const qc = useQueryClient();
  /** What is being bought: a plan, a pack id, "restore", or null. */
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<PurchaseMessage | null>(null);

  /** The state after reading the purchase back, or null when that failed. */
  const sync = async (): Promise<SyncedState | null> => {
    const res = await fetch("/api/premium/sync", { method: "POST" }).catch(() => null);
    if (!res?.ok) return null;
    const state = (await res.json()) as SyncedState;
    qc.setQueryData(AI_ACCESS_KEY, state);
    return state;
  };

  const run = async (id: string, buy: () => Promise<PurchaseResult>, done: string) => {
    if (busy) return;
    setBusy(id);
    setMessage(null);
    try {
      const result = await buy();
      if (result === "pending") setMessage({ tone: "ok", text: PENDING });
      if (result === "done") {
        const state = await sync();
        if (state?.otherAccount) setMessage({ tone: "error", text: OTHER_ACCOUNT });
        else setMessage({ tone: "ok", text: state ? done : PAID_NOT_SYNCED });
      }
      track("premium_purchase", { item: id, result });
    } catch {
      setMessage({ tone: "error", text: "Google Play couldn't finish that. You can try again." });
      track("premium_purchase", { item: id, result: "failed" });
    } finally {
      setBusy(null);
    }
  };

  return {
    busy,
    message,
    plan: (offer: PlanOffer) => void run(offer.plan, () => buyPlan(userId, offer), "You're on Premium."),
    pack: (pack: PackOffer) => void run(pack.id, () => buyPack(userId, pack), `${pack.credits} credits added.`),
    restore: async () => {
      if (busy) return;
      setBusy("restore");
      setMessage(null);
      try {
        await restorePurchases(userId);
        const state = await sync();
        if (!state) setMessage({ tone: "error", text: "Couldn't check your purchases. Try again." });
        else if (state.otherAccount) setMessage({ tone: "error", text: OTHER_ACCOUNT });
        else if (!state.premium) setMessage({ tone: "ok", text: "No active subscription on this Google account." });
      } catch {
        setMessage({ tone: "error", text: "Couldn't check your purchases. Try again." });
      } finally {
        setBusy(null);
      }
    },
  };
}
