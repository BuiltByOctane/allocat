"use client";

import { Icon } from "@/components/ui/Icon";
import type { BillCard as Card } from "@/lib/ai/bill/group";
import type { BillRead } from "./useBillReader";
import type { useBillRows } from "./useBillRows";
import { BillReview } from "./BillReview";
import { RetryText } from "../RetryText";

/** AlloCat's side of a sent bill or statement: reading, an error, or the review card. */
export function BillReadBubble({
  id,
  read,
  rows,
  onChange,
  onChooseCycle,
  onRetry,
}: {
  id: string;
  read: BillRead;
  rows: ReturnType<typeof useBillRows>;
  onChange(change: (card: Card) => Card): void;
  onChooseCycle(which: "own" | "current"): void;
  /** Reads the same file again (shown when the failure is worth retrying). */
  onRetry(): void;
}) {
  if (read.status === "reading") {
    return (
      <div className="msg-group msg-group--in">
        <div className="bubble bill-reading" role="status">
          <span className="chat-typing" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>
            {read.kind === "image"
              ? "Reading your bill…"
              : read.kind === "csv"
                ? "Reading your statement…"
                : "Reading your file…"}
          </span>
        </div>
      </div>
    );
  }
  if (read.status === "error") {
    return (
      <div className="msg-group msg-group--in">
        <div className="bubble bill-error">
          <Icon name="solar:danger-circle-bold" />
          <RetryText text={read.text} onRetry={read.retry ? onRetry : undefined} />
        </div>
      </div>
    );
  }
  return (
    <div className="msg-group msg-group--in bill-card-group">
      <BillReview cardId={id} card={read.card} rows={rows} onChange={onChange} onChooseCycle={onChooseCycle} />
    </div>
  );
}
