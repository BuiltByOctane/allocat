import { describe, expect, it } from "vitest";
import type { AdaptyPaywallProduct } from "@adapty/capacitor";
import { packOffers, planOffers } from "./offers";

const price = (amount: number) => ({ amount, currencyCode: "INR", localizedString: `₹${amount}` });

function sub(basePlanId: string, full: number, intro?: { amount: number; periods: number }) {
  return {
    vendorProductId: "allocat_premium",
    price: price(full),
    subscription: {
      subscriptionPeriod: { numberOfUnits: 1, unit: basePlanId === "yearly" ? "year" : "month" },
      android: { basePlanId },
      offer: intro
        ? {
            identifier: { id: "intro", type: "introductory" },
            phases: [{ numberOfPeriods: intro.periods, price: price(intro.amount), subscriptionPeriod: { numberOfUnits: 1, unit: "month" }, paymentMode: "pay_as_you_go" }],
          }
        : undefined,
    },
  } as unknown as AdaptyPaywallProduct;
}

describe("planOffers", () => {
  it("yearly first, with the starting price and what it renews at", () => {
    const offers = planOffers([sub("monthly", 199, { amount: 99, periods: 1 }), sub("yearly", 1799, { amount: 1499, periods: 1 })]);
    expect(offers.map(({ plan, price, intro, regular }) => ({ plan, price, intro, regular }))).toEqual([
      { plan: "yearly", price: "₹1499", intro: "for the first year", regular: "₹1799 a year" },
      { plan: "monthly", price: "₹99", intro: "for the first month", regular: "₹199 a month" },
    ]);
  });

  it("founder monthly: half price for 12 months", () => {
    expect(planOffers([sub("monthly", 199, { amount: 99, periods: 12 })])[0].intro).toBe("a month for 12 months");
  });

  it("no offer: the normal price", () => {
    expect(planOffers([sub("monthly", 199)])[0]).toMatchObject({ price: "₹199", intro: null });
  });
});

describe("packOffers", () => {
  it("known packs, smallest first", () => {
    const p = (id: string, amount: number) => ({ vendorProductId: id, price: price(amount) }) as unknown as AdaptyPaywallProduct;
    expect(packOffers([p("credits_110", 199), p("credits_25", 49), p("other", 1)]).map((x) => [x.id, x.credits, x.price])).toEqual([
      ["credits_25", 25, "₹49"],
      ["credits_110", 110, "₹199"],
    ]);
  });
});
