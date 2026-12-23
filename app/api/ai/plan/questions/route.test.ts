import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
vi.mock("@/lib/supabase/server", () => ({ getAuthedUser: async () => user, createClient: async () => ({}) }));
const flags = { ai_enabled: true, planner_enabled: true };
vi.mock("@/lib/config/serverFlags", () => ({ getServerFlags: async () => flags }));
vi.mock("@/lib/server/activity-logger", () => ({ getUserCurrency: async () => "INR" }));

const access = { ok: true };
const requireAi = vi.fn(async (...args: unknown[]) => {
  void args;
  return access.ok
    ? { ok: true, premium: true, userId: "u1", refund: async () => {} }
    : { ok: false, response: Response.json({ error: "premium_required", feature: "chat" }, { status: 402 }) };
});
const recordAiCost = vi.fn(async () => {});
vi.mock("@/lib/server/aiAccess", () => ({
  requireAi: (...a: unknown[]) => requireAi(...a),
  recordAiCost: (...a: unknown[]) => recordAiCost(...(a as [])),
}));

let tokenValid = false;
vi.mock("@/lib/server/planTokens", () => ({
  openPlan: () => "plan-1",
  takePlanUse: () => tokenValid,
}));

const runReadTool = vi.fn(async (...args: unknown[]) => {
  void args;
  return { content: "{}", isError: false };
});
const loadOwned = vi.fn(async () => ({ budgets: {}, categories: {}, items: {}, goals: {}, cycleOffsets: {} }));
vi.mock("@/lib/server/planner/readTools", () => ({
  loadOwned: () => loadOwned(),
  runReadTool: (...a: unknown[]) => runReadTool(...a),
}));

const create = vi.fn();
vi.mock("@/lib/server/claude", () => ({
  aiModel: () => "m",
  claude: () => ({ messages: { create: (...a: unknown[]) => create(...a) } }),
}));

import { POST } from "./route";

const body = { offset: 1, fresh: true, start: "2027-01-11", end: "2027-02-10", today: "2026-12-21", pending: "" };
const good = {
  questions: [
    { text: "Rent was 18,000 last cycle. Same this cycle?", kind: "choice", options: ["Same", "Goes up"], allowOther: true },
    { text: "Income this cycle?", kind: "amount", options: [], allowOther: false },
  ],
};

function modelReply(json: unknown, stop_reason = "end_turn") {
  return { stop_reason, content: [{ type: "text", text: JSON.stringify(json) }], usage: { input_tokens: 1, output_tokens: 1 } };
}

function req(b: unknown) {
  return new Request("http://localhost/api/ai/plan/questions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(b),
  });
}

beforeEach(() => {
  user = { id: "u1" };
  flags.ai_enabled = true;
  flags.planner_enabled = true;
  access.ok = true;
  tokenValid = false;
  requireAi.mockClear();
  recordAiCost.mockClear();
  runReadTool.mockClear();
  create.mockReset();
  create.mockResolvedValue(modelReply(good));
});

describe("POST /api/ai/plan/questions", () => {
  it("returns questions and a token for a premium user", async () => {
    const res = await POST(req(body));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ token: "plan-1", questions: [{ id: "q1", kind: "choice" }, { id: "q2", kind: "amount" }] });
    expect(requireAi).toHaveBeenCalledWith("chat", { ref: "plan-1", cost: 6 });
    expect(recordAiCost).toHaveBeenCalled();
  });

  it("reads this cycle, the target cycle, history, goals and debts", async () => {
    await POST(req(body));
    const calls = runReadTool.mock.calls.map((c) => [c[0], c[1]]);
    expect(calls).toEqual(
      expect.arrayContaining([
        ["get_cycle", { offset: 0 }],
        ["get_cycle", { offset: 1 }],
        ["get_cycle_history", { n: 3 }],
        ["get_goals", {}],
        ["get_debts", {}],
      ]),
    );
  });

  it("402 when no try is left", async () => {
    access.ok = false;
    expect((await POST(req(body))).status).toBe(402);
    expect(create).not.toHaveBeenCalled();
  });

  it("a valid token skips the access check", async () => {
    access.ok = false;
    tokenValid = true;
    const res = await POST(req({ ...body, token: "plan-1" }));
    expect(res.status).toBe(200);
    expect(requireAi).not.toHaveBeenCalled();
    expect((await res.json()).token).toBe("plan-1");
  });

  it("502 with the token when the model returns nothing usable", async () => {
    create.mockResolvedValueOnce(modelReply({ questions: [] }));
    const res = await POST(req(body));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "model", token: "plan-1" });
  });

  it("502 with the token on a refusal or a model error", async () => {
    create.mockResolvedValueOnce(modelReply(good, "refusal"));
    expect((await POST(req(body))).status).toBe(502);
    create.mockRejectedValueOnce(new Error("boom"));
    const res = await POST(req(body));
    expect(res.status).toBe(502);
    expect((await res.json()).token).toBe("plan-1");
  });

  it("502 with the token when reading the budget fails after the try was spent", async () => {
    loadOwned.mockRejectedValueOnce(new Error("db down"));
    const res = await POST(req(body));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "model", token: "plan-1" });
  });

  it("400 for a bad offset or missing dates", async () => {
    expect((await POST(req({ ...body, offset: 2 }))).status).toBe(400);
    expect((await POST(req({ ...body, start: "soon" }))).status).toBe(400);
  });

  it("tells the model which cycle is planned", async () => {
    await POST(req(body));
    const params = create.mock.calls[0][0] as { messages: { content: string }[] };
    expect(params.messages[0].content).toContain("11 Jan to 10 Feb: a fresh plan");
  });

  it("401 when signed out", async () => {
    user = null;
    expect((await POST(req(body))).status).toBe(401);
  });

  it("403 when the planner is switched off", async () => {
    flags.planner_enabled = false;
    expect((await POST(req(body))).status).toBe(403);
  });
});
