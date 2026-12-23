import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * The one place the app reaches Claude (all AI runs on the Claude API; user
 * decision 2026-12-21). Each feature's model can be swapped by env var.
 */
export type ClaudeFeature = "chat" | "voice" | "bill" | "notify";

const DEFAULT_MODEL = "claude-sonnet-5-5";

const ENV: Record<ClaudeFeature, string> = {
  chat: "ANTHROPIC_CHAT_MODEL",
  voice: "ANTHROPIC_VOICE_MODEL",
  bill: "ANTHROPIC_BILL_MODEL",
  notify: "ANTHROPIC_NOTIFY_MODEL",
};

export function aiModel(feature: ClaudeFeature): string {
  return process.env[ENV[feature]] || DEFAULT_MODEL;
}

let client: Anthropic | null = null;

export function claude(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/**
 * One short structured-output request; the JSON text of the answer, or null
 * on refusal, a missing key, a timeout or any error. For small background
 * texts (weekly insight, overspend message) that have a static fallback.
 */
export async function askClaudeJson(o: {
  feature: ClaudeFeature;
  system: string;
  user: string;
  schema: Record<string, unknown>;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  try {
    const response = await claude().messages.create(
      {
        model: aiModel(o.feature),
        max_tokens: o.maxTokens ?? 1000,
        system: o.system,
        messages: [{ role: "user", content: o.user }],
        output_config: { effort: o.effort, format: { type: "json_schema", schema: o.schema } },
      },
      o.timeoutMs ? { timeout: o.timeoutMs, maxRetries: 0 } : undefined,
    );
    if (response.stop_reason === "refusal") return null;
    const text = response.content.find((b) => b.type === "text");
    return text && text.type === "text" ? text.text : null;
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error("[claude] api error", o.feature, error.status);
    else console.error("[claude] failed", o.feature, error instanceof Error ? error.message : error);
    return null;
  }
}
