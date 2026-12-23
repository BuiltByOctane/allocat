/**
 * Bill log: which statement debits are already in the ledger. A debit is
 * logged when, within one day, there is a row of the same amount, or a set of
 * rows written together that add up to it (a bill split across items shares
 * a write group in its dedupe key; an SMS split shares `original_amount`).
 * Amounts are compared to the paisa; each ledger row is used at most once.
 */
import { toISODate, type ISODate } from "@/lib/budget/period";

export interface LedgerRow {
  id: string;
  amount: number;
  occurredAt: string;
  status: "pending" | "categorized" | "ignored" | "duplicate";
  dedupeKey: string | null;
  originalAmount: number | null;
  budgetItemId: string | null;
}

export type LedgerMatch =
  | { kind: "logged"; rowIds: string[] }
  | { kind: "pending"; rowId: string }
  | { kind: "ignored"; rowId: string };

/** `manual_<groupId>_<uuid>` -> groupId; anything else -> null. */
export function groupIdOf(dedupeKey: string | null): string | null {
  if (!dedupeKey) return null;
  const parts = dedupeKey.split("_");
  return parts.length === 3 && parts[0] === "manual" && parts[1] ? parts[1] : null;
}

interface Candidate {
  rowIds: string[];
  paise: number;
  day: number;
  status: LedgerRow["status"];
}

const paise = (n: number) => Math.round(n * 100);
const dayNumber = (iso: ISODate) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
const rowDay = (occurredAt: string) =>
  dayNumber(/^\d{4}-\d{2}-\d{2}$/.test(occurredAt) ? occurredAt : toISODate(new Date(occurredAt)));

function candidatesFrom(ledger: LedgerRow[]): Candidate[] {
  const rows = ledger.filter((r) => r.status !== "duplicate");
  const out: Candidate[] = rows.map((r) => ({ rowIds: [r.id], paise: paise(r.amount), day: rowDay(r.occurredAt), status: r.status }));

  const groups = new Map<string, LedgerRow[]>();
  for (const r of rows) {
    const g = groupIdOf(r.dedupeKey);
    if (g && r.status === "categorized") groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    out.push({
      rowIds: members.map((m) => m.id),
      paise: members.reduce((s, m) => s + paise(m.amount), 0),
      day: Math.min(...members.map((m) => rowDay(m.occurredAt))),
      status: "categorized",
    });
  }

  const splits = new Map<string, LedgerRow[]>();
  for (const r of rows) {
    if (r.originalAmount == null || r.status !== "categorized") continue;
    const k = `${paise(r.originalAmount)}|${rowDay(r.occurredAt)}`;
    splits.set(k, [...(splits.get(k) ?? []), r]);
  }
  for (const members of splits.values()) {
    if (members.length < 2) continue;
    const total = members.reduce((s, m) => s + paise(m.amount), 0);
    if (total !== paise(members[0].originalAmount!)) continue;
    out.push({ rowIds: members.map((m) => m.id), paise: total, day: rowDay(members[0].occurredAt), status: "categorized" });
  }
  return out;
}

export function matchLedger(
  lines: { key: string; date: ISODate; amount: number }[],
  ledger: LedgerRow[],
): Map<string, LedgerMatch> {
  const candidates = candidatesFrom(ledger);
  const used = new Set<string>();
  const result = new Map<string, LedgerMatch>();
  const order = [...lines].sort((a, b) => b.amount - a.amount);
  // Single rows first for every debit, then sums for what is left: a sum must
  // never take rows that a debit of their own amount needs.
  for (const singles of [true, false]) {
    for (const line of order) {
      if (result.has(line.key)) continue;
      const want = paise(line.amount);
      const day = dayNumber(line.date);
      let best: Candidate | null = null;
      for (const c of candidates) {
        if ((c.rowIds.length === 1) !== singles) continue;
        if (c.paise !== want || Math.abs(c.day - day) > 1) continue;
        if (c.rowIds.some((id) => used.has(id))) continue;
        if (!best || Math.abs(c.day - day) < Math.abs(best.day - day)) best = c;
      }
      if (!best) continue;
      best.rowIds.forEach((id) => used.add(id));
      if (best.status === "pending") result.set(line.key, { kind: "pending", rowId: best.rowIds[0] });
      else if (best.status === "ignored") result.set(line.key, { kind: "ignored", rowId: best.rowIds[0] });
      else result.set(line.key, { kind: "logged", rowIds: best.rowIds });
    }
  }
  return result;
}
