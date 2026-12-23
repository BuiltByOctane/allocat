import { describe, expect, it } from "vitest";
import { BILL_TOTAL_KEY, buildCard, canEditAmount, cardMatches, retargetGroup, rowAmount, setGroupAmount, setLineQuantity, splitGroup } from "./group";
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

describe("splitGroup", () => {
  it("turns each line of a row into its own row, in place, on the same item", () => {
    const a = billLine({ date: "2026-12-02", amount: 100, description: "Swiggy" });
    const b = billLine({ date: "2026-12-03", amount: 50, description: "Zepto" });
    const other = billLine({ date: "2026-12-04", amount: 30, candidateId: null, newItemName: "Cleaning" });
    const c = card([a, b, other]);
    const groc = c.groups[0];
    const split = splitGroup(c, groc.key);
    expect(split.groups.map((g) => [g.key, g.itemId, g.name, g.total, g.split, g.lines.map((l) => l.key)])).toEqual([
      [`${groc.key}|${a.key}`, "dec-groc", "Groceries", 100, true, [a.key]],
      [`${groc.key}|${b.key}`, "dec-groc", "Groceries", 50, true, [b.key]],
      [c.groups[1].key, null, "Cleaning", 30, false, [other.key]],
    ]);
    expect(split.groups[0].lines[0].date).toBe("2026-12-02");
    expect(split.logged).toBe(c.logged);
  });

  it("gives each split row only its own pending SMS row", () => {
    const a = billLine({ amount: 10 });
    const b = billLine({ amount: 20 });
    const c = card([a, b], new Map<string, LedgerMatch>([[b.key, { kind: "pending", rowId: "sms9" }]]));
    const split = splitGroup(c, c.groups[0].key);
    expect(split.groups.map((g) => g.pendingSms)).toEqual([{}, { [b.key]: "sms9" }]);
  });

  it("leaves a one-line row and an unknown key alone", () => {
    const c = card([billLine({ amount: 10 })]);
    expect(splitGroup(c, c.groups[0].key)).toBe(c);
    expect(splitGroup(c, "nope")).toBe(c);
  });
});

describe("retargetGroup", () => {
  it("moves a row to another item of its cycle and keeps its key and lines", () => {
    const base = card([billLine({ amount: 10 }), billLine({ amount: 20 })]);
    const split = splitGroup(base, base.groups[0].key);
    const moved = retargetGroup(split, split.groups[1].key, { kind: "item", id: "dec-sip", name: "SIP", categoryName: "Savings" });
    expect(moved.groups[0]).toBe(split.groups[0]);
    expect(moved.groups[1]).toMatchObject({ key: split.groups[1].key, itemId: "dec-sip", name: "SIP", category: "Savings", total: 20 });
  });

  it("keeps the row's category when the item's is not one of the four", () => {
    const c = card([billLine({ amount: 10 })]);
    const moved = retargetGroup(c, c.groups[0].key, { kind: "item", id: "x", name: "Rent", categoryName: "Bills" });
    expect(moved.groups[0]).toMatchObject({ itemId: "x", name: "Rent", category: "Needs" });
  });

  it("turns a row into a new item named after its line", () => {
    const c = card([billLine({ amount: 10, description: "Swiggy order", category: "Wants" })]);
    const moved = retargetGroup(c, c.groups[0].key, { kind: "new" });
    expect(moved.groups[0]).toMatchObject({ itemId: null, name: "Swiggy order", category: "Wants" });
  });

  it("prefers the model's new item name and does nothing for a row already there", () => {
    const c = card([billLine({ amount: 10, candidateId: null, newItemName: "Cleaning" })]);
    expect(retargetGroup(c, c.groups[0].key, { kind: "new" })).toBe(c);
    const onItem = retargetGroup(c, c.groups[0].key, { kind: "item", id: "dec-groc", name: "Groceries", categoryName: "Needs" });
    expect(retargetGroup(onItem, c.groups[0].key, { kind: "new" }).groups[0].name).toBe("Cleaning");
    expect(retargetGroup(onItem, c.groups[0].key, { kind: "item", id: "dec-groc", name: "Groceries", categoryName: "Needs" })).toBe(onItem);
  });
});

describe("setGroupAmount", () => {
  it("sets the amount a one-payment row writes, keeping the line as read", () => {
    const c = card([billLine({ amount: 123.41 })]);
    const edited = setGroupAmount(c, c.groups[0].key, 100.005);
    expect(edited.groups[0].editedAmount).toBe(100.01);
    expect(rowAmount(edited.groups[0])).toBe(100.01);
    expect(edited.groups[0].lines[0].amount).toBe(123.41);
    expect(edited.groups[0].total).toBe(123.41);
  });

  it("clears the edit when set back to the amount read, or to null", () => {
    const c = card([billLine({ amount: 50 })]);
    const edited = setGroupAmount(c, c.groups[0].key, 40);
    expect(setGroupAmount(edited, c.groups[0].key, 50).groups[0].editedAmount).toBeNull();
    expect(setGroupAmount(edited, c.groups[0].key, null).groups[0].editedAmount).toBeNull();
    expect(setGroupAmount(c, c.groups[0].key, 50)).toBe(c);
  });

  it("ignores amounts that are not positive numbers", () => {
    const c = card([billLine({ amount: 50 })]);
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) expect(setGroupAmount(c, c.groups[0].key, bad)).toBe(c);
  });

  it("only edits a row of one payment that is not a pending bank SMS", () => {
    const a = billLine({ amount: 10 });
    const b = billLine({ amount: 20 });
    const grouped = card([a, b]);
    expect(canEditAmount(grouped.groups[0])).toBe(false);
    expect(setGroupAmount(grouped, grouped.groups[0].key, 5)).toBe(grouped);
    const split = splitGroup(grouped, grouped.groups[0].key);
    expect(canEditAmount(split.groups[0])).toBe(true);

    const p = billLine({ amount: 30 });
    const withSms = card([p], new Map<string, LedgerMatch>([[p.key, { kind: "pending", rowId: "sms1" }]]));
    expect(canEditAmount(withSms.groups[0])).toBe(false);
    expect(setGroupAmount(withSms, withSms.groups[0].key, 25)).toBe(withSms);
  });

  it("keeps the edit when the row moves to another item", () => {
    const c = card([billLine({ amount: 50 })]);
    const edited = setGroupAmount(c, c.groups[0].key, 40);
    const moved = retargetGroup(edited, c.groups[0].key, { kind: "item", id: "dec-sip", name: "SIP", categoryName: "Savings" });
    expect(moved.groups[0]).toMatchObject({ itemId: "dec-sip", editedAmount: 40 });
  });
});

describe("setLineQuantity", () => {
  const meal = () =>
    card(
      [
        billLine({ description: "Chapati", quantity: 3, unitPrice: 20, amount: 63 }),
        billLine({ description: "Dal", quantity: 1, unitPrice: 150, amount: 157.5 }),
        billLine({ description: "Water", amount: 20 }),
      ],
      new Map(),
      "bill",
    );

  it("moves the item's amount with its count, keeping its share of tax", () => {
    const c = setGroupAmount(meal(), meal().groups[0].key, 200);
    const g = c.groups[0];
    const chapati = g.lines.find((l) => l.description === "Chapati")!;
    const next = setLineQuantity(c, g.key, chapati.key, 2);
    const row = next.groups[0];
    expect(row.lines.find((l) => l.key === chapati.key)).toMatchObject({ quantity: 2, amount: 42 });
    expect(row.total).toBe(219.5);
    expect(row.editedAmount).toBeNull();
  });

  it("uses the printed price of one when no count was printed", () => {
    const base = card([billLine({ description: "Lassi", unitPrice: 60, amount: 63 })], new Map(), "bill");
    const g = base.groups[0];
    expect(setLineQuantity(base, g.key, g.lines[0].key, 2).groups[0].lines[0]).toMatchObject({ quantity: 2, amount: 120 });
  });

  it("takes an item off at zero, and the row when it was the last", () => {
    const c = meal();
    const g = c.groups[0];
    const dal = g.lines.find((l) => l.description === "Dal")!;
    const next = setLineQuantity(c, g.key, dal.key, 0);
    expect(next.groups[0].lines.map((l) => l.description)).toEqual(["Chapati", "Water"]);
    expect(next.groups[0].total).toBe(83);
    const one = card([billLine({ quantity: 1, amount: 50 })], new Map(), "bill");
    expect(setLineQuantity(one, one.groups[0].key, one.groups[0].lines[0].key, 0).groups).toEqual([]);
  });

  it("leaves lines with no count or price, statements and bad counts alone", () => {
    const c = meal();
    const g = c.groups[0];
    const water = g.lines.find((l) => l.description === "Water")!;
    expect(setLineQuantity(c, g.key, water.key, 2)).toBe(c);
    for (const bad of [-1, Number.NaN, 20000]) expect(setLineQuantity(c, g.key, g.lines[0].key, bad)).toBe(c);
    const st = card([billLine({ quantity: 3, unitPrice: 20, amount: 60 })]);
    expect(setLineQuantity(st, st.groups[0].key, st.groups[0].lines[0].key, 2)).toBe(st);
  });
});
