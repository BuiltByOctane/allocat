import { describe, it, expect, vi, beforeEach } from "vitest";
import { pickOverspendMessage, type OverspendCtx } from "@/lib/notify/messages";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/claude", () => ({
  askClaudeJson: vi.fn(async () => {
    throw new Error("simulated AI failure");
  }),
}));
vi.mock("@/lib/server/aiAccess", () => ({ getAiAccess: async () => ({ premium: true, trials: {} }) }));
// auth + supabase server client must not break the import graph; stub minimally.
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
  }),
  // Request-scoped auth: actions read the user through this, not through a
  // fresh getUser() of their own.
  getAuthedUser: async () => ({ id: "u1" }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const ctx: OverspendCtx = {
  itemName: "Groceries",
  tier: 2,
  count: 2,
  over: 250,
  currency: "INR",
  firstOverspend: false,
  seed: "g:2",
};

describe("resolveOverspendMessage", () => {
  it("falls back to the exact static message on AI failure", async () => {
    const { resolveOverspendMessage } = await import("./notify-messages");
    const msg = await resolveOverspendMessage(ctx);
    expect(msg).toEqual(pickOverspendMessage(ctx));
  });
});

describe("generateOverspendMessage", () => {
  it("returns null on AI failure (never throws)", async () => {
    const { generateOverspendMessage } = await import("./notify-messages");
    const { toDerived } = await import("@/lib/ai/overspendPrompt");
    const { askClaudeJson } = await import("@/lib/server/claude");
    await expect(generateOverspendMessage(toDerived(ctx))).resolves.toBeNull();
    expect(askClaudeJson).toHaveBeenCalledWith(expect.objectContaining({ feature: "notify", effort: "low" }));
  });
});
