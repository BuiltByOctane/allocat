import type { VoiceSpend } from "@/lib/ai/voice/spends";

export type VoiceRowState = "idle" | "pending" | "allocated";

export interface VoiceRow extends VoiceSpend {
  state: VoiceRowState;
  /** The spend's content key (name + amount); `key` adds the occurrence. */
  base?: string;
  /** Recording the row came from; a new recording keeps older idle rows. */
  sessionId?: string;
  /** Ledger row of the logged spend (Undo deletes it). */
  txnId?: string;
  /** Name of the budget item the spend went to. */
  itemName?: string;
  /** Category the user picked for a spend that needs a new item. */
  createCategoryId?: string;
}

export type VoiceRowsAction =
  | { type: "replace"; spends: VoiceSpend[]; sessionId: string }
  | { type: "pending"; key: string }
  | { type: "allocated"; key: string; txnId: string; itemName: string }
  | { type: "undone"; key: string }
  | { type: "failed"; key: string }
  | { type: "category"; key: string; categoryId: string };

function update(rows: VoiceRow[], key: string, fn: (row: VoiceRow) => VoiceRow): VoiceRow[] {
  return rows.map((r) => (r.key === key ? fn(r) : r));
}

/**
 * Rows on the Voice log screen. Each parse returns every spend of the current
 * recording that is not allocated yet (the model is told which are), so
 * "replace" swaps that recording's idle rows wholesale: a spoken correction
 * replaces its row. Rows the user acted on, and idle rows of earlier
 * recordings, stay put. The same name + amount said twice is two spends, so
 * row keys carry an occurrence number on top of the content key.
 */
export function voiceRowsReducer(rows: VoiceRow[], action: VoiceRowsAction): VoiceRow[] {
  switch (action.type) {
    case "replace": {
      const kept = rows.filter((r) => r.state !== "idle" || r.sessionId !== action.sessionId);
      const seen = new Map<string, number>();
      for (const r of kept) {
        const base = r.base ?? r.key;
        seen.set(base, (seen.get(base) ?? 0) + 1);
      }
      const chosen = new Map(rows.filter((r) => r.createCategoryId).map((r) => [r.key, r.createCategoryId]));
      const fresh = action.spends.map((s): VoiceRow => {
        const n = seen.get(s.key) ?? 0;
        seen.set(s.key, n + 1);
        const key = `${s.key}#${n}`;
        return { ...s, key, base: s.key, sessionId: action.sessionId, state: "idle", createCategoryId: chosen.get(key) };
      });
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
