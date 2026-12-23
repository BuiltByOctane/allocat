import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({}) }));

import { packPurchases, pickSubscription } from "./premiumSync";

const sub = {
  store: "play_store",
  store_product_id: "allocat_premium",
  store_base_plan_id: "monthly",
  environment: "Production",
  originally_purchased_at: "2026-12-22T10:00:00Z",
  expires_at: "2027-01-22T10:00:00Z",
};

describe("pickSubscription", () => {
  it("reads the plan from the base plan", () => {
    expect(pickSubscription({ subscriptions: [sub] })).toEqual({
      plan: "monthly",
      store: "play_store",
      started_at: "2026-12-22T10:00:00Z",
      expires_at: "2027-01-22T10:00:00Z",
      will_renew: true,
      sandbox: false,
    });
  });

  it("takes the one that lasts longest and ignores other products", () => {
    const yearly = { ...sub, store_base_plan_id: "yearly", expires_at: "2027-12-22T10:00:00Z" };
    const other = { ...sub, store_product_id: "something_else", expires_at: "2030-01-01T00:00:00Z" };
    expect(pickSubscription({ subscriptions: [sub, other, yearly] })?.plan).toBe("yearly");
  });

  it("a cancelled or failing renewal won't renew; test purchases are marked", () => {
    expect(pickSubscription({ subscriptions: [{ ...sub, renewal_cancelled_at: "2026-12-30T00:00:00Z" }] })?.will_renew).toBe(false);
    expect(pickSubscription({ subscriptions: [{ ...sub, billing_issue_detected_at: "2027-01-22T10:00:00Z" }] })?.will_renew).toBe(false);
    expect(pickSubscription({ subscriptions: [{ ...sub, environment: "Sandbox" }] })?.sandbox).toBe(true);
  });

  it("nothing for an empty profile", () => {
    expect(pickSubscription({})).toBeNull();
    expect(pickSubscription({ subscriptions: null })).toBeNull();
  });
});

describe("packPurchases", () => {
  it("only known packs, with their credits", () => {
    const list = packPurchases({
      non_subscriptions: [
        { purchase_id: "p1", store_product_id: "credits_50", purchased_at: "2026-12-22T00:00:00Z" },
        { purchase_id: "p2", store_product_id: "unknown", purchased_at: "2026-12-22T00:00:00Z" },
      ],
    });
    expect(list.map((p) => [p.purchase_id, p.credits])).toEqual([["p1", 50]]);
  });
});
