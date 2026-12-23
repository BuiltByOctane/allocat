"use client";

import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { retargetGroup, setGroupAmount, splitGroup, type BillCard as Card } from "@/lib/ai/bill/group";
import type { useBillRows } from "./useBillRows";
import { BillCard } from "./BillCard";

/**
 * One read document's review card wired to its row actions (Allocate,
 * Create, Undo, Ungroup, edit a payment's amount or item). Used by Bill log
 * and Chat. Ungroup and edits change the card itself; row state stays keyed
 * by group.
 */
export function BillReview({
  cardId,
  card,
  rows,
  onChange,
  onChooseCycle,
}: {
  cardId: string;
  card: Card;
  rows: ReturnType<typeof useBillRows>;
  onChange(change: (card: Card) => Card): void;
  onChooseCycle(which: "own" | "current"): void;
}) {
  const fmt = useFormatCurrency();
  const haptic = useHaptic();
  const idle = (groupKey: string) => rows.stateOf(`${cardId}:${groupKey}`).state === "idle";

  return (
    <BillCard
      cardId={cardId}
      card={card}
      fmt={fmt}
      stateOf={rows.stateOf}
      categoryFor={rows.categoryFor}
      onPickCategory={(key, id) => {
        haptic.selection();
        rows.setCategory(key, id);
      }}
      onAllocate={(group) => void rows.allocate(cardId, card, group)}
      onAllocateAll={() => void rows.allocateAll(cardId, card)}
      onUndo={(key) => void rows.undo(key)}
      onSplit={(group) => {
        if (!idle(group.key)) return;
        haptic.selection();
        onChange((c) => splitGroup(c, group.key));
      }}
      onEdit={(group, edit) => {
        if (!idle(group.key)) return;
        haptic.selection();
        if (edit.target) rows.retarget(`${cardId}:${group.key}`);
        onChange((c) => {
          const moved = edit.target ? retargetGroup(c, group.key, edit.target) : c;
          return edit.amount === null ? moved : setGroupAmount(moved, group.key, edit.amount);
        });
      }}
      madeItems={rows.madeItems}
      onChooseCycle={(which) => {
        haptic.selection();
        onChooseCycle(which);
      }}
    />
  );
}
