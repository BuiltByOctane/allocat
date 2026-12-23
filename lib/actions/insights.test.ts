import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ getAuthedUser: async () => ({ id: "u1" }) }));

let premium = true;
vi.mock("@/lib/server/aiAccess", () => ({
  getAiAccess: async () => ({ premium, trials: {} }),
}));
const askClaudeJson = vi.fn();
vi.mock("@/lib/server/claude", () => ({
  askClaudeJson: (...a: unknown[]) => askClaudeJson(...a),
}));

vi.mock("@/lib/ai/insightPrompt", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai/insightPrompt")>()),
  buildInsightPrompt: () => "week stats",
}));

import { generateWeeklyInsight } from "./insights";
import type { InsightStats } from "@/lib/sms/insightStats";

const stats = {} as InsightStats;

beforeEach(() => {
  premium = true;
  askClaudeJson.mockReset();
});

describe("generateWeeklyInsight", () => {
  it("is null without Premium and never calls Claude", async () => {
    premium = false;
    expect(await generateWeeklyInsight(stats)).toBeNull();
    expect(askClaudeJson).not.toHaveBeenCalled();
  });

  it("asks Claude at low effort for the insight JSON", async () => {
    askClaudeJson.mockResolvedValue(JSON.stringify({ title: "Calm week", body: "Food is on track." }));
    expect(await generateWeeklyInsight(stats)).toEqual({ title: "Calm week", body: "Food is on track." });
    expect(askClaudeJson).toHaveBeenCalledWith(expect.objectContaining({ feature: "notify", effort: "low" }));
  });

  it("is null when Claude fails", async () => {
    askClaudeJson.mockResolvedValue(null);
    expect(await generateWeeklyInsight(stats)).toBeNull();
  });
});
