import Anthropic from "@anthropic-ai/sdk";
import { aiModel, claude } from "@/lib/server/claude";
import { recordAiCost, requireAi } from "@/lib/server/aiAccess";
import { getAuthedUser } from "@/lib/supabase/server";
import { getServerFlags } from "@/lib/config/serverFlags";
import { rateLimit } from "@/lib/server/rateLimit";
import { containsSystemPromptLeak, isPromptExtraction, REFUSAL_TEXT } from "@/lib/ai/guard";
import {
  BILL_CHAT_LIMITS,
  BILL_CHAT_SCHEMA,
  buildBillChatSystemPrompt,
  buildBillChatUserText,
  validateChatReply,
  type BillChatContext,
} from "@/lib/ai/bill/cardChat";
import { readChatContext } from "@/lib/ai/bill/cardChatInput";

/**
 * Bill log chat: a message about the newest review card -> a short reply and
 * the card changes it asks for (Claude, structured output). Reads no user
 * data and writes nothing: the card arrives under aliases, and the client
 * applies the changes it can still make. One message costs one credit, or a
 * free Chat try.
 */
export const runtime = "nodejs";

const WINDOW_MS = 10 * 60 * 1000;
const MESSAGES_PER_WINDOW = 30;
const BILL_CHAT_COST = 1;

interface ChatBody {
  message: string;
  history: { role: "user" | "assistant"; text: string }[];
  context: BillChatContext;
  currency: string;
  today: string;
}

function readBody(raw: unknown): ChatBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (!message || message.length > BILL_CHAT_LIMITS.messageChars) return null;
  const context = readChatContext(b.context);
  if (!context) return null;
  const history = (Array.isArray(b.history) ? b.history : [])
    .filter(
      (h): h is { role: "user" | "assistant"; text: string } =>
        !!h &&
        typeof h === "object" &&
        ((h as { role?: unknown }).role === "user" || (h as { role?: unknown }).role === "assistant") &&
        typeof (h as { text?: unknown }).text === "string" &&
        !!(h as { text: string }).text.trim(),
    )
    .slice(-BILL_CHAT_LIMITS.historyTurns)
    .map((h) => ({ role: h.role, text: h.text.slice(0, BILL_CHAT_LIMITS.messageChars) }));
  const currency = typeof b.currency === "string" && /^[A-Z]{3}$/.test(b.currency) ? b.currency : "INR";
  const today =
    typeof b.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10);
  return { message, history, context, currency, today };
}

export async function POST(request: Request) {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const flags = await getServerFlags();
  if (!flags.ai_enabled || !flags.bill_enabled) return Response.json({ error: "off" }, { status: 403 });

  const body = readBody(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "bad_request" }, { status: 400 });

  // Guard first: a refused message never reaches the model or spends a try.
  if ([body.message, ...body.history.filter((h) => h.role === "user").map((h) => h.text)].some(isPromptExtraction)) {
    return Response.json({ reply: REFUSAL_TEXT, actions: [] });
  }

  const limit = rateLimit(`billchat:${user.id}`, MESSAGES_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }

  const access = await requireAi("chat", { cost: BILL_CHAT_COST });
  if (!access.ok) return access.response;

  // Earlier turns go as plain text; only the newest message carries the card.
  const turns: Anthropic.MessageParam[] = body.history.map((h) => ({ role: h.role, content: h.text }));
  turns.push({ role: "user", content: buildBillChatUserText(body.context, body.message) });
  while (turns.length && turns[0].role !== "user") turns.shift();

  try {
    const model = aiModel("bill");
    const response = await claude().messages.create({
      model,
      max_tokens: 3000,
      system: buildBillChatSystemPrompt(body.currency, body.today),
      messages: turns,
      output_config: { effort: "low", format: { type: "json_schema", schema: BILL_CHAT_SCHEMA } },
    });
    void recordAiCost(user.id, "bill", model, response.usage);
    const text = response.content.find((b) => b.type === "text");
    if (response.stop_reason === "refusal" || !text || text.type !== "text") {
      await access.refund();
      return Response.json({ error: "model" }, { status: 502 });
    }
    const reply = validateChatReply(JSON.parse(text.text), body.context);
    // A reply that quotes the system prompt is dropped, with its actions.
    if (containsSystemPromptLeak(reply.reply)) return Response.json({ reply: REFUSAL_TEXT, actions: [] });
    return Response.json(reply);
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error("[bill/chat] model error", error.status);
    else console.error("[bill/chat] failed", error instanceof Error ? error.message : error);
    await access.refund();
    return Response.json({ error: "model" }, { status: 502 });
  }
}
