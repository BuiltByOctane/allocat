import type { Persona } from "@/lib/wrapped/persona";
import type { CardBlocks, SlideId } from "@/lib/wrapped/slides";
import type { WrappedStats } from "@/lib/wrapped/types";

/** Everything /wrapped needs, as returned by `getWrapped()`. */
export interface WrappedPayload {
  stats: WrappedStats;
  persona: Persona;
  slides: SlideId[];
  card: CardBlocks;
  /** Relative URL of the 1080×1920 share PNG, cache-busted by computed_at. */
  shareUrl: string;
  /** True for admins — they may open /wrapped while `wrapped_open` is off. */
  canPreview: boolean;
}

export type GetWrappedResult =
  | { ok: true; data: WrappedPayload }
  | { ok: false; reason: "unauthenticated" | "closed" | "error" };
