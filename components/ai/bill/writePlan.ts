/**
 * Bill log: what one Allocate writes for a row. A bill is one payment, so all
 * of its item rows share the card's write group (a later statement sums them
 * back to the debit). Statement debits are separate payments: one ledger row
 * each, no write group, or the matching pending SMS row allocated instead.
 * Debits that reached the ledger since the card was read (another card, the
 * SMS inbox) are skipped, so the same money is never logged twice.
 */
import type { BillCard, BillGroup } from "@/lib/ai/bill/group";
import { matchLedger, type LedgerRow } from "@/lib/ai/bill/dedupe";

export type WriteStep =
  | { kind: "spend"; amount: number; label: string; occurredAt: string; groupId: string | null }
  | { kind: "sms"; smsId: string };

export function writePlan(card: BillCard, group: BillGroup, cardGroupId: string, ledger: LedgerRow[]): WriteStep[] {
  if (card.docType === "bill") {
    return [
      {
        kind: "spend",
        amount: group.total,
        label: card.merchant ?? group.name,
        occurredAt: group.lines[0]?.date ?? "",
        groupId: cardGroupId,
      },
    ];
  }
  const fresh = matchLedger(
    group.lines.filter((l) => !group.pendingSms[l.key]),
    ledger,
  );
  const steps: WriteStep[] = [];
  for (const line of group.lines) {
    const smsId = group.pendingSms[line.key];
    const now = fresh.get(line.key);
    if (smsId) steps.push({ kind: "sms", smsId });
    else if (now?.kind === "pending") steps.push({ kind: "sms", smsId: now.rowId });
    else if (!now) {
      steps.push({ kind: "spend", amount: line.amount, label: line.description, occurredAt: line.date, groupId: null });
    }
  }
  return steps;
}
