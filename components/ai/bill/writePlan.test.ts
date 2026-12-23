import { describe, expect, it } from "vitest";
import { writePlan } from "./writePlan";
import { buildCard, retargetGroup, setGroupAmount, splitGroup } from "@/lib/ai/bill/group";
import { resolveLines } from "@/lib/ai/bill/resolve";
import { matchLedger, type LedgerRow } from "@/lib/ai/bill/dedupe";
import { billLine, candidates, dec, nov } from "@/lib/ai/bill/testFixtures";
import type { BillLine, BillParse } from "@/lib/ai/bill/lines";

function cardOf(lines: BillLine[], docType: BillParse["docType"]) {
  const parse: BillParse = { docType, merchant: "Big Bazaar", lines };
  return buildCard(parse, resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1), new Map());
}

describe("writePlan", () => {
  it("writes each bill group as one row under the card's shared write group", () => {
    const card = cardOf(
      [billLine({ amount: 1800 }), billLine({ amount: 500, candidateId: null, newItemName: "Household" })],
      "bill",
    );
    const plans = card.groups.map((g) => writePlan(card, g, "card-1", []));
    expect(plans).toEqual([
      [{ kind: "spend", amount: 1800, label: "Big Bazaar", occurredAt: "2026-12-10", groupId: "card-1" }],
      [{ kind: "spend", amount: 500, label: "Big Bazaar", occurredAt: "2026-12-10", groupId: "card-1" }],
    ]);
  });

  it("lets a later statement see the whole split bill as logged", () => {
    const card = cardOf(
      [billLine({ amount: 1800 }), billLine({ amount: 500, candidateId: null, newItemName: "Household" })],
      "bill",
    );
    const ledger: LedgerRow[] = card.groups.flatMap((g, i) =>
      writePlan(card, g, "card-1", []).map((w, j) => ({
        id: `r${i}${j}`,
        amount: w.kind === "spend" ? w.amount : 0,
        occurredAt: "2026-12-10T12:00:00",
        status: "categorized" as const,
        dedupeKey: `manual_${w.kind === "spend" ? w.groupId : ""}_u${i}${j}`,
        originalAmount: null,
        budgetItemId: "i",
      })),
    );
    const m = matchLedger([{ key: "debit", date: "2026-12-10", amount: 2300 }], ledger);
    expect(m.get("debit")?.kind).toBe("logged");
  });

  it("writes statement debits one by one with no write group", () => {
    const card = cardOf([billLine({ amount: 100, date: "2026-12-03" }), billLine({ amount: 50, date: "2026-12-04" })], "statement");
    expect(writePlan(card, card.groups[0], "card-1", [])).toEqual([
      { kind: "spend", amount: 100, label: "Big Bazaar", occurredAt: "2026-12-03", groupId: null },
      { kind: "spend", amount: 50, label: "Big Bazaar", occurredAt: "2026-12-04", groupId: null },
    ]);
  });

  it("allocates a matching pending SMS row instead of writing a new one", () => {
    const card = cardOf([billLine({ amount: 100 })], "statement");
    const group = { ...card.groups[0], pendingSms: { [card.groups[0].lines[0].key]: "sms1" } };
    expect(writePlan(card, group, "card-1", [])).toEqual([{ kind: "sms", smsId: "sms1" }]);
  });

  it("skips statement debits that were logged since the card was read", () => {
    const card = cardOf([billLine({ amount: 100, date: "2026-12-03" }), billLine({ amount: 50, date: "2026-12-04" })], "statement");
    const ledger: LedgerRow[] = [
      { id: "other-card", amount: 100, occurredAt: "2026-12-03T12:00:00", status: "categorized", dedupeKey: "manual_x", originalAmount: null, budgetItemId: "i" },
    ];
    expect(writePlan(card, card.groups[0], "card-1", ledger)).toEqual([
      { kind: "spend", amount: 50, label: "Big Bazaar", occurredAt: "2026-12-04", groupId: null },
    ]);
  });

  it("allocates a pending SMS that arrived after the card was read", () => {
    const card = cardOf([billLine({ amount: 100, date: "2026-12-03" })], "statement");
    const ledger: LedgerRow[] = [
      { id: "sms7", amount: 100, occurredAt: "2026-12-03T12:00:00", status: "pending", dedupeKey: null, originalAmount: null, budgetItemId: null },
    ];
    expect(writePlan(card, card.groups[0], "card-1", ledger)).toEqual([{ kind: "sms", smsId: "sms7" }]);
  });

  it("writes each split statement row as its own debit with its own date", () => {
    const base = cardOf([billLine({ amount: 100, date: "2026-12-03" }), billLine({ amount: 50, date: "2026-12-04" })], "statement");
    const split = splitGroup(base, base.groups[0].key);
    const card = retargetGroup(split, split.groups[1].key, { kind: "item", id: "dec-sip", name: "SIP", categoryName: "Savings" });
    expect(card.groups.map((g) => [g.itemId, writePlan(card, g, "card-1", [])])).toEqual([
      ["dec-groc", [{ kind: "spend", amount: 100, label: "Big Bazaar", occurredAt: "2026-12-03", groupId: null }]],
      ["dec-sip", [{ kind: "spend", amount: 50, label: "Big Bazaar", occurredAt: "2026-12-04", groupId: null }]],
    ]);
  });

  it("still skips a split debit that reached the ledger since the card was read", () => {
    const base = cardOf([billLine({ amount: 100, date: "2026-12-03" }), billLine({ amount: 50, date: "2026-12-04" })], "statement");
    const card = splitGroup(base, base.groups[0].key);
    const ledger: LedgerRow[] = [
      { id: "sms7", amount: 100, occurredAt: "2026-12-03T12:00:00", status: "pending", dedupeKey: null, originalAmount: null, budgetItemId: null },
      { id: "r1", amount: 50, occurredAt: "2026-12-04T12:00:00", status: "categorized", dedupeKey: null, originalAmount: null, budgetItemId: "i" },
    ];
    expect(card.groups.map((g) => writePlan(card, g, "card-1", ledger))).toEqual([[{ kind: "sms", smsId: "sms7" }], []]);
  });

  it("writes split bill rows under the card's shared write group", () => {
    const base = cardOf([billLine({ amount: 1800 }), billLine({ amount: 500 })], "bill");
    const card = splitGroup(base, base.groups[0].key);
    expect(card.groups.map((g) => writePlan(card, g, "card-1", []))).toEqual([
      [{ kind: "spend", amount: 1800, label: "Big Bazaar", occurredAt: "2026-12-10", groupId: "card-1" }],
      [{ kind: "spend", amount: 500, label: "Big Bazaar", occurredAt: "2026-12-10", groupId: "card-1" }],
    ]);
  });

  it("writes the typed amount for a statement payment but still checks the bank's amount", () => {
    const base = cardOf([billLine({ amount: 100, date: "2026-12-03" })], "statement");
    const card = setGroupAmount(base, base.groups[0].key, 60);
    expect(writePlan(card, card.groups[0], "card-1", [])).toEqual([
      { kind: "spend", amount: 60, label: "Big Bazaar", occurredAt: "2026-12-03", groupId: null },
    ]);
    const ledger: LedgerRow[] = [
      { id: "r1", amount: 100, occurredAt: "2026-12-03T12:00:00", status: "categorized", dedupeKey: null, originalAmount: null, budgetItemId: "i" },
    ];
    expect(writePlan(card, card.groups[0], "card-1", ledger)).toEqual([]);
  });

  it("writes the typed amount for a bill row", () => {
    const base = cardOf([billLine({ amount: 1800 }), billLine({ amount: 500, candidateId: null, newItemName: "Household" })], "bill");
    const card = setGroupAmount(base, base.groups[1].key, 450);
    expect(writePlan(card, card.groups[1], "card-1", [])).toEqual([
      { kind: "spend", amount: 450, label: "Big Bazaar", occurredAt: "2026-12-10", groupId: "card-1" },
    ]);
  });
});
