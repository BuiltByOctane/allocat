import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
let entitlement: { premium: boolean } | null = null;
let trials: { feature: string; used: number }[] = [];
const rpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthedUser: async () => user,
  createClient: async () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "ai_entitlements"
            ? { maybeSingle: async () => ({ data: entitlement, error: null }) }
            : Promise.resolve({ data: trials, error: null }),
      }),
    }),
  }),
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc }) }));

import { getAiAccess, recordAiCost, requireAi } from "./aiAccess";

beforeEach(() => {
  user = { id: "u1" };
  entitlement = null;
  trials = [];
  rpc.mockReset();
});

describe("getAiAccess", () => {
  it("reports Premium and each try", async () => {
    entitlement = { premium: true };
    trials = [{ feature: "chat", used: 3 }];
    expect(await getAiAccess("u1")).toEqual({
      premium: true,
      trials: { chat: { used: 3, limit: 5 }, voice: { used: 0, limit: 1 }, bill: { used: 0, limit: 1 } },
    });
  });
});

describe("requireAi", () => {
  it("401 without a user", async () => {
    user = null;
    const r = await requireAi("chat");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(401);
  });

  it("lets Premium through without spending a try", async () => {
    entitlement = { premium: true };
    expect(await requireAi("chat")).toEqual({ ok: true, premium: true, userId: "u1" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("spends a try when not Premium", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect(await requireAi("voice", { ref: "s1" })).toEqual({ ok: true, premium: false, userId: "u1" });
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
      recordAiCost("u1", "chat", "claude-opus-5-5", {
        input_tokens: 10,
        output_tokens: 5,
        cache_read_input_tokens: 2,
        cache_creation_input_tokens: 1,
      }),
    ).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("record_ai_cost", {
      p_user: "u1",
      p_feature: "chat",
      p_model: "claude-opus-5-5",
      p_input: 10,
      p_output: 5,
      p_cache_read: 2,
      p_cache_write: 1,
      p_audio_seconds: 0,
    });
  });
});
