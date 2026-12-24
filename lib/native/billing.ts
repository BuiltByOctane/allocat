import { packOffers, planOffers, PLACEMENT, type PackOffer, type PlanOffer } from "@/lib/premium/offers";

/**
 * Google Play purchases through Adapty (Android app only). The Adapty
 * customer user id is the AlloCat user id, set before every call so a purchase
 * can never land on the previously signed-in account. Whether an account is
 * Premium is decided by our server, which reads the purchase back from Adapty.
 */

/** Android versionCode of the first build with Play billing. */
export const BILLING_MIN_BUILD = 17;

const API_KEY = process.env.NEXT_PUBLIC_ADAPTY_PUBLIC_KEY;

export type PurchaseResult = "done" | "cancelled" | "pending";

let activated: Promise<void> | null = null;
let identified: string | null = null;

async function ready(userId: string) {
  if (!API_KEY) throw new Error("billing key missing");
  const { adapty } = await import("@adapty/capacitor");
  activated ??= adapty.activate({ apiKey: API_KEY, params: { customerUserId: userId } }).catch((error: unknown) => {
    activated = null;
    throw error;
  });
  await activated;
  if (identified !== userId) {
    await adapty.identify({ customerUserId: userId });
    identified = userId;
  }
  return adapty;
}

async function products(userId: string, placementId: string) {
  const adapty = await ready(userId);
  const flow = await adapty.getFlow({ placementId });
  return adapty.getPaywallProducts({ flow });
}

export async function loadPlans(userId: string, founder: boolean): Promise<PlanOffer[]> {
  const offers = planOffers(await products(userId, founder ? PLACEMENT.founder : PLACEMENT.premium));
  if (offers.length === 0) throw new Error("no plans from Play");
  return offers;
}

export async function loadPacks(userId: string): Promise<PackOffer[]> {
  const packs = packOffers(await products(userId, PLACEMENT.credits));
  if (packs.length === 0) throw new Error("no packs from Play");
  return packs;
}

async function buy(userId: string, product: PlanOffer["product"]): Promise<PurchaseResult> {
  const adapty = await ready(userId);
  const result = await adapty.makePurchase({ product });
  if (result.type === "user_cancelled") return "cancelled";
  // UPI and cash payments can finish minutes later; the webhook turns it on then.
  if (result.type === "pending") return "pending";
  return "done";
}

export const buyPlan = (userId: string, offer: PlanOffer) => buy(userId, offer.product);
export const buyPack = (userId: string, pack: PackOffer) => buy(userId, pack.product);

/** Brings back a subscription bought with this Google account (new phone, reinstall). Our server gives it only to the AlloCat account that bought it. */
export async function restorePurchases(userId: string): Promise<void> {
  const adapty = await ready(userId);
  await adapty.restorePurchases();
}

/** On sign-out: the next account must not inherit this one's Adapty profile. */
export async function logoutBilling(): Promise<void> {
  if (!activated) return;
  identified = null;
  const { adapty } = await import("@adapty/capacitor");
  await adapty.logout().catch(() => {});
}
