/**
 * Bill log: the review card for one document. Lines are grouped by budget
 * item within their own cycle; lines already in the ledger, lines that are not
 * spends and lines with no budget for their date are set apart.
 */
import type { ISODate } from "@/lib/budget/period";
import type { VoiceCategory } from "@/lib/ai/voice/spends";
import type { BillParse, DocType } from "./lines";
import { matchLedger, type LedgerMatch, type LedgerRow } from "./dedupe";
import type { ResolvedLine } from "./resolve";

/** The match key a bill's total is checked under (bills are not deduped per line). */
export const BILL_TOTAL_KEY = "__bill_total";

export interface BillGroup {
  key: string;
  budgetId: string;
  cycleMonth: number;
  cycleYear: number;
  itemId: string | null;
  name: string;
  category: VoiceCategory;
  lines: ResolvedLine[];
  total: number;
  /** line key -> an existing pending SMS row to allocate instead of writing a new one. */
  pendingSms: Record<string, string>;
  /** A row split out of a group (splitGroup): one line, shown by its own description. */
  split: boolean;
  /** The amount the user typed for a one-payment row (setGroupAmount); null = as read. */
  editedAmount: number | null;
}

export interface BillCard {
  docType: DocType;
  merchant: string | null;
  dateFrom: ISODate | null;
  dateTo: ISODate | null;
  groups: BillGroup[];
  logged: ResolvedLine[];
  notLogged: ResolvedLine[];
  noBudget: { month: number; year: number; lines: ResolvedLine[] }[];
  billAlreadyLogged: { amount: number; date: ISODate } | null;
  /** A bill dated before this cycle: which budget it goes to is asked first (see cycleChoice.ts). */
  cycleChoice: CycleChoice | null;
  /** The answer; rows show once it is set. */
  cycleChosen: "own" | "current" | null;
}

export interface CycleChoice {
  billDate: ISODate;
  /** The budget of the cycle the bill's date falls in, or null when that cycle has none. */
  own: { budgetId: string; month: number; year: number } | null;
  /** The cycle the bill's date falls in, named even when it has no budget. */
  ownLabel: { month: number; year: number };
  current: { budgetId: string; month: number; year: number };
}

const round = (n: number) => Math.round(n * 100) / 100;

export function buildCard(parse: BillParse, resolved: ResolvedLine[], matches: Map<string, LedgerMatch>): BillCard {
  const isBill = parse.docType === "bill";
  const groups = new Map<string, BillGroup>();
  const logged: ResolvedLine[] = [];
  const notLogged: ResolvedLine[] = [];
  const noBudget = new Map<string, { month: number; year: number; lines: ResolvedLine[] }>();

  for (const line of resolved) {
    const match = isBill ? undefined : matches.get(line.key);
    if (match?.kind === "ignored") continue;
    if (match?.kind === "logged") {
      logged.push(line);
      continue;
    }
    if (line.notLogged) {
      notLogged.push(line);
      continue;
    }
    if (!line.cycle) {
      const label = line.noBudgetLabel!;
      const k = `${label.year}-${label.month}`;
      const entry = noBudget.get(k) ?? { ...label, lines: [] };
      entry.lines.push(line);
      noBudget.set(k, entry);
      continue;
    }
    const name = line.itemId
      ? (line.cycle.items.find((i) => i.id === line.itemId)?.name ?? line.description)
      : (line.newItemName ?? line.description);
    const key = `${line.cycle.budgetId}:${line.itemId ?? `new:${name.toLowerCase()}:${line.category}`}`;
    const group =
      groups.get(key) ??
      ({
        key,
        budgetId: line.cycle.budgetId,
        cycleMonth: line.cycle.month,
        cycleYear: line.cycle.year,
        itemId: line.itemId,
        name,
        category: line.category,
        lines: [],
        total: 0,
        pendingSms: {},
        split: false,
        editedAmount: null,
      } satisfies BillGroup);
    group.lines.push(line);
    group.total = round(group.total + line.amount);
    if (match?.kind === "pending") group.pendingSms[line.key] = match.rowId;
    groups.set(key, group);
  }

  const dates = resolved.map((l) => l.date).sort();
  const total = round(resolved.reduce((s, l) => s + l.amount, 0));
  return {
    docType: parse.docType,
    merchant: parse.merchant,
    dateFrom: dates[0] ?? null,
    dateTo: dates[dates.length - 1] ?? null,
    groups: [...groups.values()],
    logged,
    notLogged,
    noBudget: [...noBudget.values()],
    billAlreadyLogged:
      isBill && matches.get(BILL_TOTAL_KEY)?.kind === "logged" && dates[0] ? { amount: total, date: dates[0] } : null,
    cycleChoice: null,
    cycleChosen: null,
  };
}

const FIXED: VoiceCategory[] = ["Needs", "Wants", "Savings", "Other"];

/**
 * Ungroup one row: each of its lines becomes a row of its own, in the same
 * place and on the same item, so each can then be moved to another item and
 * allocated (or undone) by itself. A row of one line is left as it is.
 */
export function splitGroup(card: BillCard, groupKey: string): BillCard {
  const i = card.groups.findIndex((g) => g.key === groupKey);
  const group = card.groups[i];
  if (!group || group.lines.length < 2) return card;
  const rows: BillGroup[] = group.lines.map((line) => ({
    ...group,
    key: `${group.key}|${line.key}`,
    lines: [line],
    total: line.amount,
    pendingSms: group.pendingSms[line.key] ? { [line.key]: group.pendingSms[line.key] } : {},
    split: true,
    editedAmount: null,
  }));
  return { ...card, groups: [...card.groups.slice(0, i), ...rows, ...card.groups.slice(i + 1)] };
}

/**
 * A row's amount can be changed when it is one payment (ungroup a group
 * first) and is not a bank SMS already in AlloCat (that row is allocated as
 * it is, so its amount cannot differ).
 */
export function canEditAmount(group: BillGroup): boolean {
  return group.lines.length === 1 && Object.keys(group.pendingSms).length === 0;
}

/** What Allocate writes for a row: the typed amount, else what was read. */
export function rowAmount(group: BillGroup): number {
  return group.editedAmount ?? group.total;
}

/**
 * Set the amount one payment is logged with. The line keeps the amount that
 * was read, so the duplicate check still finds the bank's debit; null (or
 * the amount as read) clears the edit.
 */
export function setGroupAmount(card: BillCard, groupKey: string, amount: number | null): BillCard {
  const group = card.groups.find((g) => g.key === groupKey);
  if (!group || !canEditAmount(group)) return card;
  let next: number | null = null;
  if (amount !== null) {
    if (!Number.isFinite(amount) || amount <= 0) return card;
    const rounded = round(amount);
    next = rounded === group.total ? null : rounded;
  }
  if (next === group.editedAmount) return card;
  return { ...card, groups: card.groups.map((g) => (g.key === groupKey ? { ...g, editedAmount: next } : g)) };
}

/** A bill item whose count can change: the bill printed its quantity or its price of one. */
export function canChangeQuantity(card: BillCard, line: ResolvedLine): boolean {
  return card.docType === "bill" && (!!line.quantity || !!line.unitPrice);
}

/**
 * "I had 2, not 3": a bill item's count changes and its amount moves with it,
 * keeping the share of tax and charges it carried (amount per unit as read),
 * or the printed price of one when no count was printed. Zero takes the item
 * off the card. Its row's total follows; a typed row amount is cleared.
 */
export function setLineQuantity(card: BillCard, groupKey: string, lineKey: string, quantity: number): BillCard {
  const group = card.groups.find((g) => g.key === groupKey);
  const line = group?.lines.find((l) => l.key === lineKey);
  if (!group || !line || !canChangeQuantity(card, line)) return card;
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > 10000) return card;
  const qty = Math.round(quantity * 1000) / 1000;
  if (qty === line.quantity) return card;
  let lines: ResolvedLine[];
  if (qty === 0) lines = group.lines.filter((l) => l.key !== lineKey);
  else {
    const amount = line.quantity ? round((line.amount * qty) / line.quantity) : round((line.unitPrice ?? 0) * qty);
    if (amount <= 0) return card;
    lines = group.lines.map((l) => (l.key === lineKey ? { ...l, quantity: qty, amount } : l));
  }
  if (lines.length === 0) return { ...card, groups: card.groups.filter((g) => g.key !== groupKey) };
  const pendingSms = { ...group.pendingSms };
  if (qty === 0) delete pendingSms[lineKey];
  const next: BillGroup = {
    ...group,
    lines,
    total: round(lines.reduce((s, l) => s + l.amount, 0)),
    pendingSms,
    editedAmount: null,
  };
  return { ...card, groups: card.groups.map((g) => (g.key === groupKey ? next : g)) };
}

/** Where a row goes: an item of its own cycle (or one made on this card), or a new item. */
export type GroupTarget = { kind: "item"; id: string; name: string; categoryName: string } | { kind: "new" };

/**
 * Point one row at another item of its cycle, or at a new item named after
 * its line. The row keeps its key, so its Allocate state stays with it.
 */
export function retargetGroup(card: BillCard, groupKey: string, target: GroupTarget): BillCard {
  const group = card.groups.find((g) => g.key === groupKey);
  if (!group) return card;
  let next: BillGroup;
  if (target.kind === "item") {
    if (group.itemId === target.id) return card;
    const fixed = FIXED.find((c) => c.toLowerCase() === target.categoryName.trim().toLowerCase());
    next = { ...group, itemId: target.id, name: target.name, category: fixed ?? group.category };
  } else {
    if (!group.itemId) return card;
    const first = group.lines[0];
    const name = group.lines.find((l) => l.newItemName)?.newItemName ?? first?.description ?? group.name;
    next = { ...group, itemId: null, name, category: first?.category ?? group.category };
  }
  return { ...card, groups: card.groups.map((g) => (g.key === groupKey ? next : g)) };
}

/**
 * What of this document is already in the ledger. A bill is checked by its
 * total; a statement debit by itself, and only debits that would be logged
 * (a card bill payment must not take the row a real spend needs).
 */
export function cardMatches(
  parse: BillParse,
  resolved: ResolvedLine[],
  ledger: LedgerRow[],
  billDate: ISODate,
): Map<string, LedgerMatch> {
  if (parse.docType === "bill") {
    const total = round(resolved.reduce((s, l) => s + l.amount, 0));
    return matchLedger([{ key: BILL_TOTAL_KEY, date: billDate, amount: total }], ledger);
  }
  return matchLedger(
    resolved.filter((l) => !l.notLogged),
    ledger,
  );
}
