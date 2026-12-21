import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
vi.mock("@/lib/supabase/server", () => ({ getAuthedUser: async () => user }));
vi.mock("@/lib/config/serverFlags", () => ({
  getServerFlags: async () => ({ ai_enabled: true, daily_ai_messages: 30 }),
}));
// The old daily counter says the account is far past 30: there is no cap any more.
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc: async () => ({ data: 999, error: null }) }),
}));
vi.mock("@/lib/actions/ai-chat", () => ({ buildFinancialContext: async () => "User currency: INR" }));
const openRouterChat = vi.fn();
vi.mock("@/lib/server/openrouter", () => ({ openRouterChat: (...a: unknown[]) => openRouterChat(...a) }));

const access = { ok: true };
const requireAi = vi.fn(async () =>
  access.ok
    ? { ok: true, premium: false, userId: "u1" }
    : { ok: false, response: Response.json({ error: "premium_required", feature: "chat" }, { status: 402 }) },
);
vi.mock("@/lib/server/aiAccess", () => ({ requireAi: () => requireAi(), recordAiCost: async () => {} }));

import { POST } from "./route";

function req(text: string) {
  return new Request("http://localhost/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: text }] }),
  });
}

let n = 0;
beforeEach(() => {
  user = { id: `u${++n}` };
  access.ok = true;
  requireAi.mockClear();
  openRouterChat.mockReset();
  openRouterChat.mockResolvedValue(new Response("data: [DONE]\n\n", { status: 200 }));
});

describe("POST /api/ai/chat gate", () => {
  it("answers an off-topic message without spending a free try", async () => {
    const res = await POST(req("write me a poem about the sea"));
    expect(res.status).toBe(200);
    expect(requireAi).not.toHaveBeenCalled();
  });

  it("402 when no free message is left", async () => {
    access.ok = false;
    const res = await POST(req("how much did I spend on food?"));
    expect(res.status).toBe(402);
    expect(openRouterChat).not.toHaveBeenCalled();
  });

  it("has no daily cap", async () => {
    const res = await POST(req("how much did I spend on food?"));
    expect(res.status).toBe(200);
  });
});
