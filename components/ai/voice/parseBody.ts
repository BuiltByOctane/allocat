import type { VoiceLanguageCode } from "@/lib/ai/voice/languages";
import type { VoiceCandidateItem } from "@/lib/ai/voice/spends";

/** A committed phrase, stamped with the language its recording started in. */
export interface ParseRequest {
  transcript: string;
  sessionId: string;
  language: VoiceLanguageCode;
}

/**
 * The /api/ai/voice/parse body. The language comes from the phrase itself: a
 * parse queued behind a slow one can run after the next recording has started
 * in another language, so reading the current pick would mislabel it.
 */
export function buildParseBody(
  req: ParseRequest,
  ctx: { items: VoiceCandidateItem[]; allocated: { name: string; amount: number }[]; currency: string },
) {
  return {
    sessionId: req.sessionId,
    transcript: req.transcript,
    items: ctx.items,
    allocated: ctx.allocated,
    currency: ctx.currency,
    language: req.language,
  };
}
