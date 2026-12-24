import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** In-memory stand-ins for premium_subscriptions and the claim RPC. */
const rows = new Map<string, Record<string, unknown>>();
const owners = new Map<string, string>();
let claimError: { message: string } | null = null;
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      upsert: async (row: Record<string, unknown>) => {
        rows.set(row.user_id as string, row);
        return { error: null };
      },
      delete: () => ({
        eq: async (_: string, id: string) => {
          rows.delete(id);
          return { error: null };
        },
      }),
    }),
    rpc: async (_: string, a: { p_tx: string; p_user: string }) => {
      if (claimError) return { data: null, error: claimError };
      if (!owners.has(a.p_tx)) owners.set(a.p_tx, a.p_user);
      return { data: owners.get(a.p_tx) === a.p_user, error: null };
    },
  }),
}));

import { packPurchases, pickSubscription, syncPremium } from "./premiumSync";

const sub = {
  store: "play_store",
  store_product_id: "allocat_premium",
  store_base_plan_id: "monthly",
  store_original_transaction_id: "GPA.1",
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

describe("syncPremium", () => {
  let subscriptions: unknown[];
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-24T00:00:00Z"), toFake: ["Date"] });
    rows.clear();
    owners.clear();
    claimError = null;
    subscriptions = [sub];
    process.env.ADAPTY_SECRET_KEY = "test";
    vi.stubGlobal("fetch", async () => Response.json({ data: { subscriptions } }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("a second account on the same phone does not get the buyer's subscription", async () => {
    expect(await syncPremium("buyer")).toEqual({ otherAccount: false });
    expect(await syncPremium("second")).toEqual({ otherAccount: true });
    expect([...rows.keys()]).toEqual(["buyer"]);
    // The buyer keeps it when synced again (renewal, reinstall).
    await syncPremium("buyer");
    expect([...rows.keys()]).toEqual(["buyer"]);
  });

  it("takes Premium away from an account that only inherited it", async () => {
    owners.set("GPA.1", "buyer");
    rows.set("second", { user_id: "second" });
    await syncPremium("second");
    expect(rows.has("second")).toBe(false);
  });

  it("an account's own subscription counts even next to a longer inherited one", async () => {
    owners.set("GPA.1", "buyer");
    subscriptions = [sub, { ...sub, store_original_transaction_id: "GPA.2", expires_at: "2027-01-10T10:00:00Z" }];
    expect(await syncPremium("second")).toEqual({ otherAccount: false });
    expect(rows.get("second")?.expires_at).toBe("2027-01-10T10:00:00Z");
  });

  it("throws and changes nothing when the owner can't be checked", async () => {
    rows.set("buyer", { user_id: "buyer" });
    claimError = { message: "down" };
    await expect(syncPremium("buyer")).rejects.toThrow("down");
    expect(rows.has("buyer")).toBe(true);
  });
});
