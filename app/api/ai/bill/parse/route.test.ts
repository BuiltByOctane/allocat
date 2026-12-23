import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
vi.mock("@/lib/supabase/server", () => ({ getAuthedUser: async () => user }));

const flags = { ai_enabled: true, bill_enabled: true };
vi.mock("@/lib/config/serverFlags", () => ({ getServerFlags: async () => flags }));

const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  class Anthropic {
    static APIError = APIError;
    messages = { create: (...a: unknown[]) => create(...a) };
  }
  return { default: Anthropic, APIError };
});

const access = { ok: true, premium: true };
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const requireAi = vi.fn(async (..._args: unknown[]) =>
  !user
    ? { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) }
    : access.ok
      ? { ok: true, premium: access.premium, userId: user.id, refund: async () => {} }
      : { ok: false, response: Response.json({ error: "premium_required", feature: "bill" }, { status: 402 }) },
);
vi.mock("@/lib/server/aiAccess", () => ({
  requireAi: (...a: unknown[]) => requireAi(...a),
  recordAiCost: async () => {},
}));
let tokenValid = false;
vi.mock("@/lib/server/billDocs", () => ({
  openBillDoc: () => "doc-1",
  takeBillDocRead: () => tokenValid,
}));

import { POST, maxDuration } from "./route";

const candidates = [{ id: "c1", name: "Groceries", category: "Needs" }];

function req(body: unknown) {
  return new Request("http://localhost/api/ai/bill/parse", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const textBody = { text: "Big Bazaar milk 120", candidates, currency: "INR", today: "2026-12-21" };

function modelReply(json: unknown, stop_reason = "end_turn") {
  return { stop_reason, content: [{ type: "text", text: JSON.stringify(json) }] };
}

const reply = {
  docType: "bill",
  merchant: "Big Bazaar",
  lines: [
    { date: "2026-12-18", description: "Milk", amount: 120, candidateId: "c1", category: "Needs", newItemName: null, kind: "spend" },
    { date: "2026-12-18", description: "Soap", amount: 40, candidateId: "c7", category: "Needs", newItemName: "Toiletries", kind: "spend" },
  ],
};

let n = 0;
describe("POST /api/ai/bill/parse", () => {
  beforeEach(() => {
    user = { id: `u${++n}` };
    flags.ai_enabled = true;
    flags.bill_enabled = true;
    create.mockReset();
    create.mockResolvedValue(modelReply(reply));
    access.ok = true;
    access.premium = true;
    tokenValid = false;
    requireAi.mockClear();
  });

  it("401 without a user", async () => {
    user = null;
    expect((await POST(req(textBody))).status).toBe(401);
  });

  it("403 when AI or bill log is switched off", async () => {
    flags.bill_enabled = false;
    expect((await POST(req(textBody))).status).toBe(403);
    flags.bill_enabled = true;
    flags.ai_enabled = false;
    expect((await POST(req(textBody))).status).toBe(403);
  });

  it("400 for bad bodies", async () => {
    const bad = [
      { ...textBody, images: ["aGk="] },
      { candidates, currency: "INR", today: "2026-12-21" },
      { ...textBody, text: undefined, images: Array(6).fill("aGk=") },
      { ...textBody, text: "x".repeat(40001) },
      { ...textBody, candidates: Array.from({ length: 151 }, (_, i) => ({ id: `c${i}`, name: "A", category: "Needs" })) },
      { ...textBody, text: undefined, images: ["a".repeat(11_300_000)] },
    ];
    for (const body of bad) expect((await POST(req(body))).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("429 with Retry-After after 20 reads in the window", async () => {
    for (let i = 0; i < 20; i++) expect((await POST(req(textBody))).status).toBe(200);
    const res = await POST(req(textBody));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("502 on a refusal", async () => {
    create.mockResolvedValue(modelReply({}, "refusal"));
    expect((await POST(req(textBody))).status).toBe(502);
  });

  it("returns validated lines", async () => {
    const res = await POST(req(textBody));
    expect(res.status).toBe(200);
    const { parse } = await res.json();
    expect(parse.docType).toBe("bill");
    expect(parse.lines.map((l: { candidateId: string | null }) => l.candidateId)).toEqual(["c1", null]);
  });

  it("sends images as base64 JPEG blocks before the text block", async () => {
    await POST(req({ images: ["aGk=", "aGk="], candidates, currency: "INR", today: "2026-12-21" }));
    const content = create.mock.calls[0][0].messages[0].content;
    expect(content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "aGk=" } });
    expect(content[1].type).toBe("image");
    expect(content[2].type).toBe("text");
    expect(content[2].text).toMatch(/attached image/);
  });

  it("says the read was too long when the model runs out of tokens", async () => {
    create.mockResolvedValue({ stop_reason: "max_tokens", content: [{ type: "text", text: '{"docType":"statement","lines":[' }] });
    const res = await POST(req(textBody));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("too_long");
  });

  it("allows long reads to finish", () => {
    expect(maxDuration).toBeGreaterThanOrEqual(120);
  });

  it("Premium reads need no document token", async () => {
    const res = await POST(req(textBody));
    expect((await res.json()).docToken).toBeUndefined();
  });

  it("a bill costs 2 credits and a long statement 15, which keeps its token for later chunks", async () => {
    let res = await POST(req(textBody));
    expect(requireAi).toHaveBeenLastCalledWith("bill", { cost: 2 });
    expect((await res.json()).docToken).toBeUndefined();
    res = await POST(req({ ...textBody, text: "x".repeat(5000) }));
    expect(requireAi).toHaveBeenLastCalledWith("bill", { cost: 15 });
    expect((await res.json()).docToken).toBe("doc-1");
  });

  it("a free try returns a document token for the later chunks", async () => {
    access.premium = false;
    const res = await POST(req(textBody));
    expect(res.status).toBe(200);
    expect((await res.json()).docToken).toBe("doc-1");
  });

  it("a valid document token reads without another check", async () => {
    tokenValid = true;
    const res = await POST(req({ ...textBody, docToken: "doc-1" }));
    expect(res.status).toBe(200);
    expect(requireAi).not.toHaveBeenCalled();
  });

  it("a used-up document token falls back to the check, which refuses", async () => {
    access.ok = false;
    const res = await POST(req({ ...textBody, docToken: "old" }));
    expect(res.status).toBe(402);
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps the free try's document token when the read fails, so a retry works", async () => {
    access.premium = false;
    create.mockResolvedValue(modelReply({}, "refusal"));
    const res = await POST(req(textBody));
    expect(res.status).toBe(502);
    expect((await res.json()).docToken).toBe("doc-1");
  });
});
