import { CREDIT_COST } from "@/lib/premium/plans";
import type Anthropic from "@anthropic-ai/sdk";
import { createClient, getAuthedUser } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/server/rateLimit";
import { getServerFlags } from "@/lib/config/serverFlags";
import { recordAiCost, requireAi } from "@/lib/server/aiAccess";
import { aiModel, claude } from "@/lib/server/claude";
import { getUserCurrency } from "@/lib/server/activity-logger";
import { loadOwned, runReadTool, type ReadCtx } from "@/lib/server/planner/readTools";
import { openPlan, takePlanUse } from "@/lib/server/planTokens";
import {
  QUESTIONS_SCHEMA,
  buildQuestionsSystemPrompt,
  buildQuestionsUser,
  validateQuestions,
  type PlanTarget,
} from "@/lib/ai/planner/questions";

/**
 * Budget planning, call 1: reads the user's budget and writes 4 to 6
 * interview questions about it (one structured Claude call, no tool loop).
 * Mints the plan token that lets the retries and the Planner call that makes
 * the plan through without spending another free try. Nothing is written.
 * Spec: docs/superpowers/specs/2026-12-21-budget-planning-interview-design.md.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

/** Questions plus retries in one sitting; the Planner keeps its own limit. */
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60_000;
const PENDING_MAX = 1000;
const TOKEN_MAX = 200;

interface Body {
  target: PlanTarget;
  today: string;
  pending: string;
  token: string | null;
}

function readBody(raw: unknown): Body | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const iso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (b.offset !== 0 && b.offset !== 1) return null;
  if (!iso(b.today) || !iso(b.start) || !iso(b.end) || typeof b.fresh !== "boolean") return null;
  const pending = typeof b.pending === "string" ? b.pending.slice(0, PENDING_MAX) : "";
  const token = typeof b.token === "string" && b.token.length <= TOKEN_MAX ? b.token : null;
  return { target: { offset: b.offset, fresh: b.fresh, start: b.start, end: b.end }, today: b.today, pending, token };
}

/** This cycle, the planned one, recent history, goals and debts, as text for the model. */
async function readData(ctx: ReadCtx, offset: 0 | 1): Promise<string> {
  const reads: [string, Record<string, unknown>][] = [
    ["get_cycle", { offset: 0 }],
    ...(offset === 1 ? ([["get_cycle", { offset: 1 }]] as [string, Record<string, unknown>][]) : []),
    ["get_cycle_history", { n: 3 }],
    ["get_goals", {}],
    ["get_debts", {}],
  ];
  const results = await Promise.all(reads.map(([name, input]) => runReadTool(name, input, ctx)));
  return reads
    .map(([name, input], i) => `${name}${"offset" in input ? ` (offset ${input.offset})` : ""}: ${results[i].isError ? "unavailable" : results[i].content}`)
    .join("\n");
}

export async function POST(req: Request) {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const flags = await getServerFlags();
  if (!flags.ai_enabled || !flags.planner_enabled) return Response.json({ error: "off" }, { status: 403 });

  const limited = rateLimit(`ai-plan:${user.id}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!limited.ok) {
    return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limited.retryAfter) } });
  }

  const body = readBody(await req.json().catch(() => null));
  if (!body) return Response.json({ error: "bad_request" }, { status: 400 });

  // A retry within the same planning flow brings its token back and spends nothing.
  let token: string;
  if (body.token && takePlanUse(body.token, user.id)) token = body.token;
  else {
    token = openPlan(user.id);
    const access = await requireAi("chat", { ref: token, cost: CREDIT_COST.plan });
    if (!access.ok) return access.response;
  }

  const fail = () => Response.json({ error: "model", token }, { status: 502 });

  // The try is spent by now: any failure below must hand the token back so a retry is free.
  let currency: string;
  let data: string;
  try {
    const supabase = await createClient();
    currency = await getUserCurrency(supabase, user.id).catch(() => "INR");
    const baseCtx = { supabase, userId: user.id, today: body.today };
    const owned = await loadOwned(baseCtx);
    data = await readData({ ...baseCtx, owned }, body.target.offset);
  } catch (error) {
    console.error("[plan] reading the budget failed", error instanceof Error ? error.message : error);
    return fail();
  }

  const model = aiModel("chat");
  let response: Anthropic.Message;
  try {
    response = (await claude().messages.create(
      {
        model,
        max_tokens: 1500,
        system: buildQuestionsSystemPrompt(),
        messages: [
          {
            role: "user",
            content: buildQuestionsUser({ target: body.target, today: body.today, currency, pending: body.pending, data }),
          },
        ],
        output_config: { effort: "low", format: { type: "json_schema", schema: QUESTIONS_SCHEMA } },
      } as Anthropic.MessageCreateParamsNonStreaming,
      { timeout: 45_000, maxRetries: 0 },
    )) as Anthropic.Message;
  } catch (error) {
    console.error("[plan] questions failed", error instanceof Error ? error.message : error);
    return fail();
  }
  void recordAiCost(user.id, "chat", model, response.usage);
  if (response.stop_reason === "refusal") return fail();

  const text = response.content.find((b) => b.type === "text");
  let parsed: unknown = null;
  try {
    parsed = text && text.type === "text" ? JSON.parse(text.text) : null;
  } catch {
    parsed = null;
  }
  const questions = validateQuestions(parsed);
  if (!questions.length) return fail();
  return Response.json({ token, questions });
}
