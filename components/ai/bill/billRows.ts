/**
 * Bill log: per-row state on the review cards, keyed `${cardId}:${groupKey}`.
 * `pending` only moves an idle row, which is what makes a double tap (or
 * Allocate all over a row already in flight) log once.
 */
export interface GroupState {
  state: "idle" | "pending" | "allocated";
  /** Ledger rows written by Allocate (Undo deletes them). */
  txnIds: string[];
  /** Existing pending SMS rows allocated instead (Undo unallocates them). */
  smsIds: string[];
  /** Category picked for a new item. */
  createCategoryId: string | null;
  /** Item this row created, reused by a retry or a re-Allocate after Undo. */
  createdItemId: string | null;
}

export type BillRowsState = Record<string, GroupState>;

export type BillRowsAction =
  | { type: "pending"; key: string }
  | { type: "allocated"; key: string; txnIds: string[]; smsIds: string[] }
  | { type: "failed"; key: string }
  | { type: "undone"; key: string }
  | { type: "category"; key: string; categoryId: string }
  | { type: "created"; key: string; itemId: string }
  | { type: "retarget"; key: string };

const IDLE: GroupState = { state: "idle", txnIds: [], smsIds: [], createCategoryId: null, createdItemId: null };

export function stateOf(s: BillRowsState, key: string): GroupState {
  return s[key] ?? IDLE;
}

export function billRowsReducer(s: BillRowsState, a: BillRowsAction): BillRowsState {
  const cur = stateOf(s, a.key);
  switch (a.type) {
    case "pending":
      return cur.state === "idle" ? { ...s, [a.key]: { ...cur, state: "pending" } } : s;
    case "allocated":
      return { ...s, [a.key]: { ...cur, state: "allocated", txnIds: a.txnIds, smsIds: a.smsIds } };
    case "failed":
      return { ...s, [a.key]: { ...cur, state: "idle" } };
    case "undone":
      return { ...s, [a.key]: { ...cur, state: "idle", txnIds: [], smsIds: [] } };
    case "category":
      return { ...s, [a.key]: { ...cur, createCategoryId: a.categoryId } };
    case "created":
      return { ...s, [a.key]: { ...cur, createdItemId: a.itemId } };
    case "retarget":
      // A row moved to another item forgets the new item it was set to make.
      return cur.state === "idle" ? { ...s, [a.key]: { ...cur, createCategoryId: null, createdItemId: null } } : s;
  }
}
