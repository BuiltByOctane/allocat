import Anthropic from "@anthropic-ai/sdk";
import { createClient, getAuthedUser } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { rateLimit } from "@/lib/server/rateLimit";
import { getServerFlags } from "@/lib/config/serverFlags";
import { recordAiCost, requireAi } from "@/lib/server/aiAccess";
import { aiModel, claude } from "@/lib/server/claude";
import { getUserCurrency } from "@/lib/server/activity-logger";
import { loadOwned, READ_TOOLS, runReadTool, TOOL_STATUS } from "@/lib/server/planner/readTools";
import { takePlanUse } from "@/lib/server/planTokens";
import { PROPOSE_CHANGES_TOOL, validateChangeSet } from "@/lib/ai/planner/changes";
import { encodeEvent, type PlannerEvent } from "@/lib/ai/planner/events";
import { buildSystemPrompt, buildTurnPreamble } from "@/lib/ai/planner/prompt";
import {
  containsSystemPromptLeak,
  isPromptExtraction,
  sanitizeMessages,
  REFUSAL_TEXT,
  SSE_HEADERS,
} from "@/lib/ai/guard";
import { noEmDash } from "@/lib/text/noEmDash";

/**
 * AI Planner chat: Claude answers from the user's live data (read tools run
 * here as the user) and proposes changes as cards (`propose_changes`,
 * validated against the data it read). Nothing is written here; the phone
 * applies a card when the user taps Apply. Streams our own events (see
 * lib/ai/planner/events.ts). Premium, or one of the free messages.
 * Spec: docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md (Part 2).
 */
export const runtime = "nodejs";
export const maxDuration = 120;

const HISTORY_WINDOW = 20;
const MAX_TOOL_ROUNDS = 6;
const PENDING_MAX = 1000;
const RATE_LIMIT = 25;
const RATE_WINDOW_MS = 5 * 60 * 1000;

const TOOLS: Anthropic.Tool[] = [...READ_TOOLS, PROPOSE_CHANGES_TOOL];
const SYSTEM = buildSystemPrompt();
const TOO_MANY_LOOKUPS = "I looked at a lot there. Tell me which part you'd like to focus on.";
/** No new round starts after this, so the reply ends cleanly inside maxDuration. */
const DEADLINE_MS = 90_000;
const TOO_SLOW = "That took a while. Ask about one part and I'll be quicker.";

interface Body {
  messages: { role: "user" | "assistant"; content: string }[];
  pending: string;
  today: string;
  /** Budget planning: the token from /api/ai/plan/questions, so the plan costs no extra try. */
  planToken: string | null;
}

function readBody(raw: unknown): Body | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (!Array.isArray(b.messages)) return null;
  // Accept { role, text } (Planner) and { role, content } (older client).
  const shaped = b.messages.map((m) =>
    m && typeof m === "object"
      ? { role: (m as { role?: unknown }).role, content: (m as { text?: unknown; content?: unknown }).text ?? (m as { content?: unknown }).content }
      : m,
  );
  const messages = sanitizeMessages(shaped).slice(-HISTORY_WINDOW);
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") return null;
  const pending = typeof b.pending === "string" ? b.pending.slice(0, PENDING_MAX) : "";
  const today =
    typeof b.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10);
  const planToken = typeof b.planToken === "string" && b.planToken.length <= 200 ? b.planToken : null;
  return { messages, pending, today, planToken };
}

function sseOnce(text: string): Response {
  return new Response(encodeEvent({ type: "text", delta: text }) + encodeEvent({ type: "done" }), { headers: SSE_HEADERS });
}

export async function POST(req: Request) {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const flags = await getServerFlags();
  if (!flags.ai_enabled || !flags.planner_enabled) return Response.json({ error: "off" }, { status: 403 });

  const limited = rateLimit(`ai-chat:${user.id}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!limited.ok) {
    return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limited.retryAfter) } });
  }

  const body = readBody(await req.json().catch(() => null));
  if (!body) return Response.json({ error: "bad_request" }, { status: 400 });

  // Guard first: a refused message never reaches the model or spends a try.
  // (No keyword off-topic filter here: words like "travel" or "medical" are
  // budget item names; the system prompt keeps the Planner on money.)
  if (body.messages.some((m) => m.role === "user" && isPromptExtraction(m.content))) return sseOnce(REFUSAL_TEXT);

  // Budget planning: the questions call already spent this flow's try.
  const viaPlan = !!body.planToken && takePlanUse(body.planToken, user.id);
  let refund = async () => {};
  if (!viaPlan) {
    const access = await requireAi("chat");
    if (!access.ok) return access.response;
    refund = access.refund;
  }

  // The message counter is optional and nobody waits for it.
  void Promise.resolve()
    .then(() => createServiceClient().rpc("increment_ai_usage", { p_user: user.id }))
    .catch(() => {});

  const model = aiModel("chat");
  // Plain questions run at low effort (less thinking before the first word);
  // Budget planning keeps medium because it writes a whole plan.
  const effort = viaPlan ? "medium" : "low";

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: PlannerEvent) => controller.enqueue(encoder.encode(encodeEvent(e)));
      const total = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
      let said = "";
      let leaked = false;
      let failed = false;
      const startedAt = Date.now();

      try {
        // Set up inside the stream so the response (and the loading bubble)
        // starts at once; currency and the owned ids load side by side.
        const supabase = await createClient();
        const baseCtx = { supabase, userId: user.id, today: body.today };
        const [currency, owned] = await Promise.all([
          getUserCurrency(supabase, user.id).catch(() => "INR"),
          loadOwned(baseCtx),
        ]);
        const ctx = { ...baseCtx, owned };
        const messages: Anthropic.Beta.BetaMessageParam[] = body.messages.map((m, i) =>
          i === body.messages.length - 1
            ? {
                role: "user",
                content: [
                  { type: "text", text: buildTurnPreamble({ today: body.today, currency, pending: body.pending }) },
                  { type: "text", text: m.content },
                ],
              }
            : { role: m.role, content: m.content },
        );

        for (let round = 0; ; round++) {
          if (round > 0 && Date.now() - startedAt > DEADLINE_MS) {
            send({ type: "text", delta: (said ? "\n\n" : "") + TOO_SLOW });
            send({ type: "done" });
            return;
          }
          const s = claude().beta.messages.stream({
            model,
            max_tokens: 16000,
            system: SYSTEM,
            tools: TOOLS,
            messages,
            cache_control: { type: "ephemeral" },
            output_config: { effort },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          });
          s.on("text", (delta: string) => {
            if (leaked) return;
            if (containsSystemPromptLeak(said + delta)) {
              leaked = true;
              return;
            }
            said += delta;
            send({ type: "text", delta: noEmDash(delta) });
          });
          const message = await s.finalMessage();
          for (const k of Object.keys(total) as (keyof typeof total)[]) {
            total[k] += Number((message.usage as unknown as Record<string, number | null>)?.[k] ?? 0);
          }

          if (leaked) {
            send({ type: "text", delta: REFUSAL_TEXT });
            send({ type: "done" });
            return;
          }
          if (message.stop_reason === "refusal") {
            failed = true;
            send({ type: "error", code: "model" });
            return;
          }
          if (message.stop_reason === "pause_turn") {
            messages.push({ role: "assistant", content: message.content });
            continue;
          }
          const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
          if (toolUses.length === 0) {
            send({ type: "done" });
            return;
          }
          if (message.stop_reason === "max_tokens") {
            failed = true;
            send({ type: "error", code: "model" });
            return;
          }
          if (round >= MAX_TOOL_ROUNDS) {
            send({ type: "text", delta: (said ? "\n\n" : "") + TOO_MANY_LOOKUPS });
            send({ type: "done" });
            return;
          }

          messages.push({ role: "assistant", content: message.content });
          // Read tools run side by side; results go back in the model's order.
          const results = await Promise.all(
            toolUses.map(async (use): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
              const status = TOOL_STATUS[use.name];
              if (status) send({ type: "status", text: status });
              if (use.name === PROPOSE_CHANGES_TOOL.name) {
                const checked = validateChangeSet(use.input, ctx.owned);
                if (!checked.ok) return { type: "tool_result", tool_use_id: use.id, is_error: true, content: checked.error };
                send({ type: "card", card: { id: crypto.randomUUID(), ...checked.card } });
                return {
                  type: "tool_result",
                  tool_use_id: use.id,
                  content: "Shown to the user as a card. It is not applied: the user decides. Do not say it was changed.",
                };
              }
              const r = await runReadTool(use.name, use.input, ctx);
              return { type: "tool_result", tool_use_id: use.id, content: r.content, ...(r.isError ? { is_error: true } : {}) };
            }),
          );
          messages.push({ role: "user", content: results });
        }
      } catch (error) {
        failed = true;
        if (error instanceof Anthropic.RateLimitError) send({ type: "error", code: "busy" });
        else {
          if (error instanceof Anthropic.APIError) console.error("[ai/chat] model error", error.status);
          else console.error("[ai/chat] failed", error instanceof Error ? error.message : error);
          send({ type: "error", code: "model" });
        }
      } finally {
        // No answer reached the user: the credits go back.
        if (failed && !said) await refund();
        void recordAiCost(user.id, "chat", model, total);
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
