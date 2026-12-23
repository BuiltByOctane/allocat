import Anthropic from "@anthropic-ai/sdk";
import { aiModel, claude } from "@/lib/server/claude";
import { recordAiCost, requireAi } from "@/lib/server/aiAccess";
import { openBillDoc, takeBillDocRead } from "@/lib/server/billDocs";
import { billCost, CREDIT_COST } from "@/lib/premium/plans";
import { getAuthedUser } from "@/lib/supabase/server";
import { getServerFlags } from "@/lib/config/serverFlags";
import { rateLimit } from "@/lib/server/rateLimit";
import {
  BILL_LIMITS,
  BILL_SCHEMA,
  buildBillSystemPrompt,
  buildBillUserText,
  validateParse,
  type BillCandidate,
} from "@/lib/ai/bill/lines";

/**
 * Bill log: a bill photo (JPEG) or the masked text of a bill or statement ->
 * its lines (Claude, structured output). Reads no user data and writes
 * nothing: it only matches against the candidate names the client sent; the
 * client logs a line only when the user taps Allocate.
 */
export const runtime = "nodejs";
/** A long statement chunk can take a while to read. */
export const maxDuration = 300;

const WINDOW_MS = 10 * 60 * 1000;
const READS_PER_WINDOW = 20;

interface ParseBody {
  images: string[] | null;
  text: string | null;
  candidates: BillCandidate[];
  currency: string;
  today: string;
  /** Signed token from this document's first free-try read (later chunks). */
  docToken: string | null;
}

function readBody(raw: unknown): ParseBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const hasImages = b.images !== undefined;
  const hasText = b.text !== undefined;
  if (hasImages === hasText) return null;

  let images: string[] | null = null;
  let text: string | null = null;
  if (hasImages) {
    if (!Array.isArray(b.images) || b.images.length === 0 || b.images.length > BILL_LIMITS.images) return null;
    if (!b.images.every((i): i is string => typeof i === "string" && i.length > 0 && i.length <= BILL_LIMITS.imageChars)) return null;
    if (b.images.reduce((s, i) => s + i.length, 0) > BILL_LIMITS.imagesTotalChars) return null;
    images = b.images;
  } else {
    if (typeof b.text !== "string") return null;
    text = b.text.trim();
    if (!text || text.length > BILL_LIMITS.textChars) return null;
  }

  if (!Array.isArray(b.candidates) || b.candidates.length > BILL_LIMITS.candidates) return null;
  const candidates: BillCandidate[] = [];
  for (const c of b.candidates) {
    if (!c || typeof c !== "object") return null;
    const it = c as Record<string, unknown>;
    if (typeof it.id !== "string" || typeof it.name !== "string" || typeof it.category !== "string") return null;
    candidates.push({ id: it.id.slice(0, 10), name: it.name.slice(0, 80), category: it.category.slice(0, 40) });
  }
  const currency = typeof b.currency === "string" && /^[A-Z]{3}$/.test(b.currency) ? b.currency : "INR";
  const today =
    typeof b.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10);
  const docToken = typeof b.docToken === "string" && b.docToken.length <= 200 ? b.docToken : null;
  return { images, text, candidates, currency, today, docToken };
}

export async function POST(request: Request) {
  const user = await getAuthedUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const flags = await getServerFlags();
  if (!flags.ai_enabled || !flags.bill_enabled) return Response.json({ error: "off" }, { status: 403 });

  const body = readBody(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "bad_request" }, { status: 400 });

  const limit = rateLimit(`bill:${user.id}`, READS_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }

  // This document's token, or spend credits (or the free try) now. The token
  // returned below covers a statement's later chunks and a retry after a
  // failed read; a Premium bill read in one go needs none.
  let docToken: string | undefined;
  let keepToken = false;
  if (!(body.docToken && takeBillDocRead(body.docToken, user.id))) {
    const access = await requireAi("bill", { cost: billCost(body.text) });
    if (!access.ok) return access.response;
    docToken = openBillDoc(user.id);
    takeBillDocRead(docToken, user.id);
    keepToken = !access.premium || billCost(body.text) === CREDIT_COST.statement;
  }

  // A failed read hands the token back, so the retry costs nothing.
  const failed = (error: "model" | "too_long") =>
    Response.json(docToken ? { error, docToken } : { error }, { status: 502 });

  const content: Anthropic.ContentBlockParam[] = [
    ...(body.images ?? []).map(
      (data): Anthropic.ImageBlockParam => ({
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data },
      }),
    ),
    { type: "text", text: buildBillUserText(body.candidates, body.text) },
  ];

  try {
    const model = aiModel("bill");
    const response = await claude().messages.create({
      model,
      max_tokens: 16000,
      system: buildBillSystemPrompt(body.currency, body.today),
      messages: [{ role: "user", content }],
      output_config: { effort: "low", format: { type: "json_schema", schema: BILL_SCHEMA } },
    });
    void recordAiCost(user.id, "bill", model, response.usage);
    if (response.stop_reason === "refusal") return failed("model");
    if (response.stop_reason === "max_tokens") return failed("too_long");
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return failed("model");
    const parse = validateParse(JSON.parse(text.text), body.candidates);
    return Response.json(docToken && keepToken ? { parse, docToken } : { parse });
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error("[bill/parse] model error", error.status);
    else console.error("[bill/parse] failed", error instanceof Error ? error.message : error);
    return failed("model");
  }
}
