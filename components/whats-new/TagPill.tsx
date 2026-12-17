import type { WhatsNewTag } from "@/lib/whats-new/types";

const LABEL: Record<WhatsNewTag, string> = {
  new: "New",
  improved: "Improved",
  fixed: "Fixed",
};

const TONE: Record<WhatsNewTag, string> = {
  new: "chip--brand",
  improved: "chip--positive",
  fixed: "chip--neutral",
};

/** Small changelog tag chip (kit): New = brand, Improved = positive, Fixed = neutral. */
export function TagPill({ tag }: { tag: WhatsNewTag }) {
  return <span className={`chip wn-tag ${TONE[tag]}`}>{LABEL[tag]}</span>;
}
