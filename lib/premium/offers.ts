import type { AdaptyPaywallProduct } from "@adapty/capacitor";
import { CREDIT_PACKS, PREMIUM_PLANS, PREMIUM_SUBSCRIPTION, type PremiumPlan } from "./plans";

/**
 * Turns Adapty products into what the Premium screen shows. Every price is
 * the text Google Play returned. Adapty attaches an offer to a product only
 * when this account can use it (new subscriber, or the founder placement).
 */

/** Adapty placements: the founder one carries the founding-member offers. */
export const PLACEMENT = { premium: "premium", founder: "premium_founder", credits: "credits" } as const;

export interface PlanOffer {
  plan: PremiumPlan;
  product: AdaptyPaywallProduct;
  /** What is charged today. */
  price: string;
  /** The normal price, shown crossed out; null when today's price is not lower. */
  was: string | null;
  /** "for the first month"; null when there is no starting offer. */
  intro: string | null;
  /** The normal price it renews at, e.g. "₹199 a month". */
  regular: string;
}

export interface PackOffer {
  id: string;
  credits: number;
  price: string;
  product: AdaptyPaywallProduct;
}

const PER: Record<PremiumPlan, string> = { monthly: "a month", yearly: "a year" };

function introText(plan: PremiumPlan, periods: number): string {
  if (plan === "yearly") return periods > 1 ? `a year for ${periods} years` : "for the first year";
  return periods > 1 ? `a month for ${periods} months` : "for the first month";
}

export function planOffers(products: AdaptyPaywallProduct[]): PlanOffer[] {
  return PREMIUM_PLANS.flatMap((plan) => {
    const product = products.find(
      (p) => p.vendorProductId.split(":")[0] === PREMIUM_SUBSCRIPTION && p.subscription?.android?.basePlanId === plan,
    );
    const full = product?.price?.localizedString;
    if (!product || !full) return [];
    // A paid starting price (a free trial would show as 0 and is not used).
    const phase = product.subscription?.offer?.phases.find((ph) => ph.price.amount > 0);
    return [
      {
        plan,
        product,
        price: phase?.price.localizedString ?? full,
        was: phase && phase.price.amount < product.price!.amount ? full : null,
        intro: phase ? introText(plan, phase.numberOfPeriods || 1) : null,
        regular: `${full} ${PER[plan]}`,
      },
    ];
  });
}

export function packOffers(products: AdaptyPaywallProduct[]): PackOffer[] {
  return products
    .filter((p) => CREDIT_PACKS[p.vendorProductId] && p.price)
    .map((p) => ({ id: p.vendorProductId, credits: CREDIT_PACKS[p.vendorProductId], price: p.price!.localizedString, product: p }))
    .sort((a, b) => a.credits - b.credits);
}
