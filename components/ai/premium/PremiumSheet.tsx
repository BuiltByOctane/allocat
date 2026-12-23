"use client";

import { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Callout, Sheet } from "@/components/kit";
import { submitFeedback } from "@/lib/actions/feedback";
import { track } from "@/lib/analytics/client";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useNativeBuild } from "@/lib/hooks/useNativeBuild";
import { BILLING_MIN_BUILD } from "@/lib/native/billing";
import { offerPacks } from "@/lib/premium/plans";
import { CreditsPanel, PlanPanel, PremiumBenefits } from "./PremiumPanels";
import { useAiAccess } from "./useAiAccess";
import { usePacks, usePlans, usePurchase } from "./useBilling";

const REQUESTED_KEY = "allocat:premium-requested";
const STORE_URL = "https://play.google.com/store/apps/details?id=com.octane.allocat";
const MANAGE_URL =
  "https://play.google.com/store/account/subscriptions?sku=allocat_premium&package=com.octane.allocat";

/**
 * AlloCat Premium. A free account sees the plans; a Premium one sees its
 * credits and, when they run low, credit packs. Opened by any AI request that
 * ran out (402), a locked AI card, or Profile. Plans and packs are sold only
 * in the Android app, through Google Play.
 */
export function PremiumSheet({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const access = useAiAccess();
  const flags = useAppFlags();
  const premium = !!access.data?.premium;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={premium ? "Your Premium" : "AlloCat Premium"} className="premium-sheet">
      {access.data ? (
        premium ? (
          <Subscriber />
        ) : flags.billing_enabled ? (
          <Buy />
        ) : (
          <RequestAccess />
        )
      ) : access.isError ? (
        <Failed text="Couldn't load Premium. Check your connection." onRetry={() => void access.refetch()} />
      ) : (
        <p className="premium-note" role="status">
          Loading…
        </p>
      )}
    </Sheet>
  );
}

function Failed({ text, onRetry }: { text: string; onRetry(): void }) {
  return (
    <>
      <Callout tone="warning" icon="solar:danger-triangle-bold">
        {text}
      </Callout>
      <div className="sheet-actions">
        <button type="button" className="btn btn--gray" onClick={onRetry}>
          Try again
        </button>
      </div>
    </>
  );
}

/** Whether this device can buy: only an Android build that ships Play billing. */
function useCanBuy(): "yes" | "update" | "web" | "loading" {
  const build = useNativeBuild();
  if (!Capacitor.isNativePlatform()) return "web";
  if (build === undefined) return "loading";
  return build !== null && build >= BILLING_MIN_BUILD ? "yes" : "update";
}

function Buy() {
  const { data: access } = useAiAccess();
  const canBuy = useCanBuy();
  const plans = usePlans(access!, canBuy === "yes");
  const purchase = usePurchase(access!.userId);

  if (canBuy === "web")
    return (
      <>
        <PremiumBenefits />
        <Callout icon="solar:smartphone-2-bold">
          Premium is sold in the AlloCat Android app. Subscribe there with this account and it works here too.
        </Callout>
      </>
    );
  if (canBuy === "update")
    return (
      <>
        <PremiumBenefits />
        <Callout icon="solar:smartphone-2-bold">Update AlloCat to get Premium.</Callout>
        <div className="sheet-actions">
          <a className="btn btn--primary" href={STORE_URL} target="_blank" rel="noopener noreferrer">
            Update the app
          </a>
        </div>
      </>
    );
  if (plans.isError)
    return <Failed text="Couldn't load prices from Google Play." onRetry={() => void plans.refetch()} />;
  return (
    <PlanPanel
      offers={plans.data}
      founder={access!.founder}
      busy={purchase.busy}
      message={purchase.message}
      onBuy={purchase.plan}
      onRestore={purchase.restore}
    />
  );
}

function Subscriber() {
  const { data: access } = useAiAccess();
  const { billing_enabled } = useAppFlags();
  const canBuy = useCanBuy();
  const credits = access!.credits!;
  const wantPacks = billing_enabled && offerPacks(credits);
  const packs = usePacks(access!.userId, wantPacks && canBuy === "yes");
  const purchase = usePurchase(access!.userId);
  return (
    <CreditsPanel
      credits={credits}
      subscription={access!.subscription}
      manageUrl={MANAGE_URL}
      packs={
        !wantPacks
          ? { show: "no" }
          : canBuy === "web"
            ? { show: "web" }
            : canBuy === "update"
              ? { show: "update" }
              : packs.isError
                ? { show: "failed", retry: () => void packs.refetch() }
                : { show: "yes", items: packs.data }
      }
      busy={purchase.busy}
      message={purchase.message}
      onBuy={purchase.pack}
    />
  );
}

/** While nothing is on sale: a feedback row the admin sees in the support inbox. */
function RequestAccess() {
  // Rendered only in an open sheet (client side), so reading storage here is safe.
  const [requested, setRequested] = useState(
    () => typeof window !== "undefined" && localStorage.getItem(REQUESTED_KEY) === "1",
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = async () => {
    setSending(true);
    setError(null);
    const res = await submitFeedback({ kind: "feature", message: "Premium access request" }).catch(() => ({
      error: "Couldn't send that. Try again.",
    }));
    setSending(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    localStorage.setItem(REQUESTED_KEY, "1");
    setRequested(true);
    track("premium_requested");
  };

  return (
    <>
      <p className="sheet-text">Premium is invite-only while we test it.</p>
      <PremiumBenefits />
      {error ? (
        <p className="premium-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="sheet-actions">
        <button type="button" className="btn btn--primary" disabled={requested || sending} onClick={() => void request()}>
          {requested ? "Requested" : sending ? "Sending…" : "Request access"}
        </button>
      </div>
    </>
  );
}
