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
  };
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
