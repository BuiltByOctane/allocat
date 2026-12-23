import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
let entitlement: { premium: boolean; granted_at: string | null } | null = null;
let subscription: {
  plan: string;
  started_at: string;
  expires_at: string;
  will_renew: boolean;
  sandbox?: boolean;
  updated_at?: string;
} | null = null;
let trials: { feature: string; used: number }[] = [];
let account: Record<string, unknown> | null = null;
let founder: { user_id: string } | null = null;
let profile: { founding_member_since: string | null } | null = null;
const rpc = vi.fn();
const syncPremium = vi.fn();
vi.mock("./premiumSync", () => ({ syncPremium: (id: string) => syncPremium(id) }));

const single: Record<string, () => unknown> = {
  ai_entitlements: () => entitlement,
  premium_subscriptions: () => subscription,
  credit_accounts: () => account,
  profiles: () => profile,
};

vi.mock("@/lib/supabase/server", () => ({
  getAuthedUser: async () => user,
  createClient: async () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "ai_trials"
            ? Promise.resolve({ data: trials, error: null })
            : { maybeSingle: async () => ({ data: single[table](), error: null }) },
      }),
    }),
  }),
}));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    rpc,
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: table === "founding_members" ? founder : null, error: null }) }),
      }),
    }),
  }),
}));

import { getAiAccess, getPremiumState, needsRecheck, recordAiCost, requireAi } from "./aiAccess";

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

beforeEach(() => {
  user = { id: "u1" };
  entitlement = null;
  subscription = null;
  trials = [];
  account = null;
  founder = null;
  profile = null;
  rpc.mockReset();
  syncPremium.mockReset();
});

describe("getAiAccess", () => {
  it("reports an admin grant and each try", async () => {
    entitlement = { premium: true, granted_at: "2026-12-01T00:00:00Z" };
    trials = [{ feature: "chat", used: 3 }];
    expect(await getAiAccess("u1")).toEqual({
      premium: true,
      trials: { chat: { used: 3, limit: 5 }, voice: { used: 0, limit: 1 }, bill: { used: 0, limit: 1 } },
    });
  });

  it("a live subscription is Premium; an expired one is not", async () => {
    subscription = { plan: "monthly", started_at: inDays(-10), expires_at: inDays(20), will_renew: true };
    expect((await getAiAccess("u1")).premium).toBe(true);
    subscription = { ...subscription, expires_at: inDays(-1), will_renew: false };
    expect((await getAiAccess("u1")).premium).toBe(false);
  });

  it("a renewing subscription gets a few hours past its end for a late renewal notice", async () => {
    subscription = { plan: "monthly", started_at: inDays(-30), expires_at: inDays(-0.05), will_renew: true };
    syncPremium.mockRejectedValue(new Error("Adapty 500"));
    expect((await getAiAccess("leeway")).premium).toBe(true);
  });

  it("past its end, the subscription is read back from Adapty: an ended one turns off at once", async () => {
    subscription = {
      plan: "monthly",
      started_at: inDays(-1),
      expires_at: inDays(-0.01),
      will_renew: true,
      updated_at: inDays(-0.02),
    };
    syncPremium.mockImplementation(async () => {
      subscription = { ...subscription!, will_renew: false, updated_at: new Date().toISOString() };
    });
    const state = await getPremiumState("ended");
    expect(syncPremium).toHaveBeenCalledWith("ended");
    expect(state.premium).toBe(false);
    expect(state.credits).toBeNull();
  });

  it("a renewal the webhook missed is picked up by the recheck", async () => {
    subscription = { plan: "monthly", started_at: inDays(-40), expires_at: inDays(-1), will_renew: true };
    syncPremium.mockImplementation(async () => {
      subscription = { ...subscription!, expires_at: inDays(29), updated_at: new Date().toISOString() };
    });
    expect((await getAiAccess("renewed")).premium).toBe(true);
  });

  it("a row checked a moment ago is not checked again", async () => {
    subscription = {
      plan: "monthly",
      started_at: inDays(-1),
      expires_at: inDays(-0.01),
      will_renew: true,
      updated_at: new Date().toISOString(),
    };
    await getAiAccess("fresh");
    expect(syncPremium).not.toHaveBeenCalled();
  });

  it("a failing Adapty is asked once, not on every request", async () => {
    subscription = { plan: "monthly", started_at: inDays(-1), expires_at: inDays(-0.01), will_renew: true };
    syncPremium.mockRejectedValue(new Error("Adapty 500"));
    await getAiAccess("flaky");
    await getAiAccess("flaky");
    expect(syncPremium).toHaveBeenCalledTimes(1);
  });

  it("a test (sandbox) subscription gets minutes of leeway, not hours", async () => {
    subscription = {
      plan: "monthly",
      started_at: inDays(-0.1),
      expires_at: new Date(Date.now() - 20 * 60_000).toISOString(),
      will_renew: true,
      sandbox: true,
    };
    syncPremium.mockRejectedValue(new Error("Adapty 500"));
    expect((await getAiAccess("sandbox")).premium).toBe(false);
  });
});

describe("needsRecheck", () => {
  const now = Date.now();
  const row = (end: number, extra: object = {}) => ({
    plan: "monthly",
    started_at: inDays(-30),
    expires_at: new Date(end).toISOString(),
    will_renew: true,
    ...extra,
  });

  it("only a renewing row that has passed its end, within a few days", () => {
    expect(needsRecheck(null, now)).toBe(false);
    expect(needsRecheck(row(now + 60_000), now)).toBe(false);
    expect(needsRecheck(row(now - 60_000), now)).toBe(true);
    expect(needsRecheck(row(now - 60_000, { will_renew: false }), now)).toBe(false);
    expect(needsRecheck(row(now - 4 * 86_400_000), now)).toBe(false);
  });

  it("waits a few minutes after the last check", () => {
    expect(needsRecheck(row(now - 60_000, { updated_at: new Date(now - 60_000).toISOString() }), now)).toBe(false);
    expect(needsRecheck(row(now - 60_000, { updated_at: new Date(now - 10 * 60_000).toISOString() }), now)).toBe(true);
  });
});

describe("getPremiumState", () => {
  it("credits, the plan and founder status for a subscriber", async () => {
    subscription = { plan: "yearly", started_at: inDays(-3), expires_at: inDays(362), will_renew: true };
    founder = { user_id: "u1" };
    account = { period_start: null, period_used: 0, day: null, day_used: 0, pack_balance: 25 };
    const s = await getPremiumState("u1");
    expect(s.subscription).toMatchObject({ plan: "yearly", willRenew: true });
    expect(s.credits).toMatchObject({ monthlyLeft: 150, dailyLeft: 30, pack: 25 });
    expect(s.founder).toBe(true);
    expect(s.userId).toBe("u1");
  });

  it("founder status comes from the ledger, not the user-writable profile column", async () => {
    profile = { founding_member_since: "2026-10-05T00:00:00Z" };
    expect((await getPremiumState("u1")).founder).toBe(false);
    founder = { user_id: "u1" };
    expect((await getPremiumState("u1")).founder).toBe(true);
  });

  it("no credits for a free account", async () => {
    expect((await getPremiumState("u1")).credits).toBeNull();
  });
});

describe("requireAi", () => {
  it("401 without a user", async () => {
    user = null;
    const r = await requireAi("chat");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(401);
  });

  it("Premium spends credits, not a try, and can give them back", async () => {
    entitlement = { premium: true, granted_at: "2026-12-01T00:00:00Z" };
    rpc.mockResolvedValue({ data: { ok: true, id: "use-1" }, error: null });
    const r = await requireAi("bill", { cost: 15 });
    expect(r).toMatchObject({ ok: true, premium: true, userId: "u1" });
    expect(rpc).toHaveBeenCalledWith(
      "take_ai_credits",
      expect.objectContaining({ p_user: "u1", p_feature: "bill", p_cost: 15, p_monthly: 150, p_daily: 30 }),
    );
    if (r.ok) await r.refund();
    expect(rpc).toHaveBeenLastCalledWith("refund_ai_credits", { p_id: "use-1" });
  });

  it("each feature has its own default cost", async () => {
    entitlement = { premium: true, granted_at: null };
    rpc.mockResolvedValue({ data: { ok: true, id: "x" }, error: null });
    await requireAi("chat");
    expect(rpc).toHaveBeenLastCalledWith("take_ai_credits", expect.objectContaining({ p_cost: 3 }));
    await requireAi("voice");
    expect(rpc).toHaveBeenLastCalledWith("take_ai_credits", expect.objectContaining({ p_cost: 1 }));
  });

  it("402 with the reason when Premium credits run out", async () => {
    entitlement = { premium: true, granted_at: null };
    rpc.mockResolvedValue({ data: { ok: false, reason: "daily" }, error: null });
    const r = await requireAi("chat");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(402);
      expect(await r.response.json()).toEqual({ error: "premium_required", feature: "chat", reason: "daily" });
    }
  });

  it("a broken credit check refuses with 503, never a 'subscribe' 402", async () => {
    entitlement = { premium: true, granted_at: null };
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const r = await requireAi("chat");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(503);
  });

  it("spends a try when not Premium", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const r = await requireAi("voice", { ref: "s1" });
    expect(r).toMatchObject({ ok: true, premium: false, userId: "u1" });
    expect(rpc).toHaveBeenCalledWith("take_ai_trial", { p_user: "u1", p_feature: "voice", p_limit: 1, p_ref: "s1" });
  });

  it("402 once the tries are used", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const r = await requireAi("chat");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(402);
      expect(await r.response.json()).toEqual({ error: "premium_required", feature: "chat" });
    }
  });

  it("fails closed when the try can't be checked", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const r = await requireAi("bill");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(402);
  });
});

describe("recordAiCost", () => {
  it("records every token count and never throws", async () => {
    rpc.mockRejectedValue(new Error("down"));
    await expect(
      recordAiCost("u1", "chat", "claude-sonnet-5-5", {
        input_tokens: 10,
        output_tokens: 5,
        cache_read_input_tokens: 2,
        cache_creation_input_tokens: 1,
      }),
    ).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("record_ai_cost", {
      p_user: "u1",
      p_feature: "chat",
      p_model: "claude-sonnet-5-5",
      p_input: 10,
      p_output: 5,
      p_cache_read: 2,
      p_cache_write: 1,
      p_audio_seconds: 0,
    });
  });
});
