import { describe, expect, it } from "vitest";
import { resolveLines } from "./resolve";
import { billLine, candidates, dec, nov } from "./testFixtures";
import type { BillLine, BillParse } from "./lines";

function run(lines: BillLine[]) {
  return resolveLines({ docType: "statement", merchant: null, lines }, [nov, dec], candidates, "2026-12-21", 1);
}

describe("resolveLines", () => {
  it("puts each line in its own cycle's item of the same name", () => {
    const [a, b] = run([billLine({ date: "2026-11-05" }), billLine({ date: "2026-12-05" })]);
    expect(a.cycle?.budgetId).toBe("b-nov");
    expect(a.itemId).toBe("nov-groc");
    expect(b.cycle?.budgetId).toBe("b-dec");
    expect(b.itemId).toBe("dec-groc");
  });

  it("makes a new item when the cycle lacks the candidate", () => {
    const [a] = run([billLine({ date: "2026-11-05", candidateId: null, newItemName: "Cleaning" })]);
    expect(a.cycle?.budgetId).toBe("b-nov");
    expect(a.itemId).toBeNull();
    expect(a.notLogged).toBeNull();
  });

  it("reuses an item the line's cycle already has when the model asks for it as new", () => {
    // The model only sees the current and previous cycles' items, so an item
    // that lives only in an older cycle comes back as a "new" name.
    const [a, b] = run([
      billLine({ date: "2026-11-05", candidateId: null, newItemName: " groceries ", category: "Needs" }),
      billLine({ date: "2026-11-05", candidateId: null, newItemName: "Groceries", category: "Wants" }),
    ]);
    expect(a.itemId).toBe("nov-groc");
    expect(b.itemId).toBe("nov-groc");
  });

  it("marks a line with no budget for its date", () => {
    const [a] = run([billLine({ date: "2026-10-12" })]);
    expect(a.cycle).toBeNull();
    expect(a.noBudgetLabel).toEqual({ month: 10, year: 2026 });
  });

  it("does not log card bills, own transfers and reversed payments", () => {
    const out = run([
      billLine({ kind: "card_bill" }),
      billLine({ kind: "self_transfer" }),
      billLine({ kind: "reversed" }),
    ]);
    expect(out.map((l) => l.notLogged)).toEqual(["card_bill", "self_transfer", "reversed"]);
  });

  it("logs investments and loans only against a matching item", () => {
    const out = run([
      billLine({ kind: "investment", candidateId: "c2", date: "2026-12-05" }),
      billLine({ kind: "investment", candidateId: "c2", date: "2026-11-05" }),
      billLine({ kind: "loan", candidateId: "c3", date: "2026-12-05" }),
      billLine({ kind: "loan", candidateId: null, date: "2026-12-05" }),
    ]);
    expect(out[0].itemId).toBe("dec-sip");
    expect(out[0].notLogged).toBeNull();
    expect(out[1].notLogged).toBe("no_savings_item");
    expect(out[2].notLogged).toBe("no_loan_item");
    expect(out[3].notLogged).toBe("no_loan_item");
  });

  it("fills a missing date from the fallback", () => {
    const [a] = run([billLine({ date: null })]);
    expect(a.date).toBe("2026-12-21");
    expect(a.cycle?.budgetId).toBe("b-dec");
  });

  it("names a new item after the matched item when the line's cycle lacks it", () => {
    // SIP is a December item; a November bill matched to it makes a new "SIP" in November.
    const out = run([
      billLine({ date: "2026-11-15", candidateId: "c2", category: "Savings", description: "Paneer Tikka" }),
      billLine({ date: "2026-11-15", candidateId: "c2", category: "Savings", description: "Naan" }),
    ]);
    expect(out.map((l) => [l.cycle?.budgetId, l.itemId, l.newItemName])).toEqual([
      ["b-nov", null, "SIP"],
      ["b-nov", null, "SIP"],
    ]);
  });

  it("puts every line in the cycle it is given", () => {
    const parse: BillParse = { docType: "bill", merchant: null, lines: [billLine({ date: "2026-11-15" })] };
    const [a] = resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1, dec);
    expect(a).toMatchObject({ date: "2026-11-15", itemId: "dec-groc", noBudgetLabel: null });
    expect(a.cycle?.budgetId).toBe("b-dec");
  });
});
