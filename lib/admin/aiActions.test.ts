import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

let isAdmin = true;
vi.mock("@/lib/admin/guard", () => ({
  requireAdmin: async () => {
    if (!isAdmin) throw new Error("NEXT_NOT_FOUND");
    return { email: "admin@example.com" };
  },
}));

const upsert = vi.fn(async () => ({ error: null }));
const del = vi.fn(() => ({ eq: async () => ({ error: null }) }));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) =>
      table === "ai_entitlements" ? { upsert: (...a: unknown[]) => upsert(...(a as [])) } : { delete: () => del() },
  }),
}));

import { resetAiTrials, setAiPremium } from "./aiActions";

beforeEach(() => {
  isAdmin = true;
  upsert.mockClear();
  del.mockClear();
});

describe("setAiPremium", () => {
  it("refuses a non-admin", async () => {
    isAdmin = false;
    await expect(setAiPremium("u1", true)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("upserts the entitlement with who granted it", async () => {
    expect(await setAiPremium("u1", true, "beta tester")).toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "u1", premium: true, source: "admin", granted_by: "admin@example.com", note: "beta tester" }),
      { onConflict: "user_id" },
    );
  });
});

describe("resetAiTrials", () => {
  it("deletes the account's trial rows", async () => {
    expect(await resetAiTrials("u1")).toEqual({ ok: true });
    expect(del).toHaveBeenCalled();
  });
});
