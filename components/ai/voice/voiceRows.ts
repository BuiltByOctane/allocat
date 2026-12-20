import type { VoiceSpend } from "@/lib/ai/voice/spends";

export type VoiceRowState = "idle" | "pending" | "allocated";

export interface VoiceRow extends VoiceSpend {
  state: VoiceRowState;
  /** Ledger row of the logged spend (Undo deletes it). */
  txnId?: string;
  /** Name of the budget item the spend went to. */
  itemName?: string;
  /** Category the user picked for a spend that needs a new item. */
  createCategoryId?: string;
}

export type VoiceRowsAction =
  | { type: "replace"; spends: VoiceSpend[] }
  | { type: "pending"; key: string }
  | { type: "allocated"; key: string; txnId: string; itemName: string }
  | { type: "undone"; key: string }
  | { type: "failed"; key: string }
  | { type: "category"; key: string; categoryId: string };

function update(rows: VoiceRow[], key: string, fn: (row: VoiceRow) => VoiceRow): VoiceRow[] {
  return rows.map((r) => (r.key === key ? fn(r) : r));
}

/**
 * Rows on the Voice log screen. Each parse returns every spend said so far
 * that is not allocated yet, so "replace" swaps the idle rows wholesale (a
 * spoken correction replaces its row) while rows the user already acted on
 * stay put and are never added twice.
 */
export function voiceRowsReducer(rows: VoiceRow[], action: VoiceRowsAction): VoiceRow[] {
  switch (action.type) {
    case "replace": {
      const kept = rows.filter((r) => r.state !== "idle");
      const keptKeys = new Set(kept.map((r) => r.key));
      const chosen = new Map(rows.filter((r) => r.createCategoryId).map((r) => [r.key, r.createCategoryId]));
      const fresh = action.spends
        .filter((s) => !keptKeys.has(s.key))
        .map((s): VoiceRow => ({ ...s, state: "idle", createCategoryId: chosen.get(s.key) }));
      return [...kept, ...fresh];
    }
    case "pending": {
      const row = rows.find((r) => r.key === action.key);
      if (!row || row.state !== "idle") return rows;
      return update(rows, action.key, (r) => ({ ...r, state: "pending" }));
    }
    case "allocated":
      return update(rows, action.key, (r) => ({
        ...r,
        state: "allocated",
        txnId: action.txnId,
        itemName: action.itemName,
      }));
    case "undone":
    case "failed":
      return update(rows, action.key, (r) => ({ ...r, state: "idle", txnId: undefined }));
    case "category":
      return update(rows, action.key, (r) => ({ ...r, createCategoryId: action.categoryId }));
  }
}
