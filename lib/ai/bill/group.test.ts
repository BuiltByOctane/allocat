import { describe, expect, it } from "vitest";
import { BILL_TOTAL_KEY, buildCard, cardMatches } from "./group";
import type { LedgerRow } from "./dedupe";
import { resolveLines } from "./resolve";
import type { LedgerMatch } from "./dedupe";
import { billLine, candidates, dec, nov } from "./testFixtures";
import type { BillLine, BillParse } from "./lines";

function card(lines: BillLine[], matches = new Map<string, LedgerMatch>(), docType: BillParse["docType"] = "statement") {
  const parse: BillParse = { docType, merchant: "Big Bazaar", lines };
  return buildCard(parse, resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1), matches);
}

describe("buildCard", () => {
  it("groups lines by item and cycle and sums them", () => {
    const c = card([
      billLine({ date: "2026-12-02", amount: 100 }),
      billLine({ date: "2026-12-03", amount: 50 }),
      billLine({ date: "2026-11-03", amount: 70 }),
      billLine({ date: "2026-12-04", amount: 30, candidateId: null, newItemName: "Cleaning", category: "Needs" }),
    ]);
    expect(c.groups.map((g) => [g.budgetId, g.itemId, g.name, g.total, g.lines.length])).toEqual([
      ["b-dec", "dec-groc", "Groceries", 150, 2],
      ["b-nov", "nov-groc", "Groceries", 70, 1],
      ["b-dec", null, "Cleaning", 30, 1],
    ]);
    expect(c.dateFrom).toBe("2026-11-03");
    expect(c.dateTo).toBe("2026-12-04");
  });

  it("moves logged lines out, drops ignored ones and keeps pending SMS in the group", () => {
    const a = billLine({ amount: 10 });
    const b = billLine({ amount: 20 });
    const p = billLine({ amount: 30 });
    const matches = new Map<string, LedgerMatch>([
      [a.key, { kind: "logged", rowIds: ["r1"] }],
      [b.key, { kind: "ignored", rowId: "r2" }],
      [p.key, { kind: "pending", rowId: "sms9" }],
    ]);
    const c = card([a, b, p], matches);
    expect(c.logged.map((l) => l.key)).toEqual([a.key]);
    expect(c.groups).toHaveLength(1);
    expect(c.groups[0].lines.map((l) => l.key)).toEqual([p.key]);
    expect(c.groups[0].pendingSms).toEqual({ [p.key]: "sms9" });
  });

  it("separates not-logged lines and lines with no budget", () => {
    const c = card([billLine({ kind: "card_bill" }), billLine({ date: "2026-10-05" }), billLine({ date: "2026-10-06" })]);
    expect(c.notLogged).toHaveLength(1);
    expect(c.noBudget).toEqual([{ month: 10, year: 2026, lines: expect.any(Array) }]);
    expect(c.noBudget[0].lines).toHaveLength(2);
    expect(c.groups).toHaveLength(0);
  });

  it("flags a bill whose total is already in the ledger but keeps its rows", () => {
    const lines = [billLine({ amount: 1820 }), billLine({ amount: 480, candidateId: null, newItemName: "Cleaning" })];
    const matches = new Map<string, LedgerMatch>([[BILL_TOTAL_KEY, { kind: "logged", rowIds: ["r1"] }]]);
    const c = card(lines, matches, "bill");
    expect(c.billAlreadyLogged).toEqual({ amount: 2300, date: "2026-12-10" });
    expect(c.groups).toHaveLength(2);
  });

});

describe("cardMatches", () => {
  const ledgerRow = (amount: number): LedgerRow => ({
    id: `r${amount}`,
    amount,
    occurredAt: "2026-12-10T12:00:00",
    status: "categorized",
    dedupeKey: null,
    originalAmount: null,
    budgetItemId: "i",
  });

  it("never lets a line that is not logged take a ledger row", () => {
    const card = billLine({ kind: "card_bill", amount: 5000 });
    const spend = billLine({ amount: 5000 });
    const parse: BillParse = { docType: "statement", merchant: null, lines: [card, spend] };
    const resolved = resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1);
    const m = cardMatches(parse, resolved, [ledgerRow(5000)], "2026-12-10");
    expect(m.has(card.key)).toBe(false);
    expect(m.get(spend.key)?.kind).toBe("logged");
  });

  it("checks a bill by its total", () => {
    const lines = [billLine({ amount: 1800 }), billLine({ amount: 500 })];
    const parse: BillParse = { docType: "bill", merchant: null, lines };
    const resolved = resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1);
    const m = cardMatches(parse, resolved, [ledgerRow(2300)], "2026-12-10");
    expect(m.get(BILL_TOTAL_KEY)?.kind).toBe("logged");
  });
});
