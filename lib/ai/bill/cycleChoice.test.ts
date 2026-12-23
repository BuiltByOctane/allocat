import { describe, expect, it } from "vitest";
import { cardFor, pastBillChoice, type CardSource } from "./cycleChoice";
import { billLine, candidates, dec, nov } from "./testFixtures";
import type { BillLine, BillParse } from "./lines";

function src(lines: BillLine[], docType: BillParse["docType"] = "bill"): CardSource {
  return {
    parse: { docType, merchant: "Barbeque Nation", lines },
    cycles: [nov, dec],
    candidates,
    fallback: lines[0]?.date ?? "2026-12-21",
    startDay: 1,
    matches: new Map(),
    today: "2026-12-21",
  };
}

describe("pastBillChoice", () => {
  it("asks for a bill dated in an earlier cycle", () => {
    expect(pastBillChoice(src([billLine({ date: "2026-11-15" })]))).toEqual({
      billDate: "2026-11-15",
      own: { budgetId: "b-nov", month: 11, year: 2026 },
      ownLabel: { month: 11, year: 2026 },
      current: { budgetId: "b-dec", month: 12, year: 2026 },
    });
  });

  it("names the bill's month when that cycle has no budget", () => {
    const c = pastBillChoice(src([billLine({ date: "2026-10-05" })]));
    expect(c).toMatchObject({ own: null, ownLabel: { month: 10, year: 2026 } });
  });

  it("does not ask for this cycle's bills, statements, or when there is no budget now", () => {
    expect(pastBillChoice(src([billLine({ date: "2026-12-02" })]))).toBeNull();
    expect(pastBillChoice(src([billLine({ date: "2026-11-15" })], "statement"))).toBeNull();
    expect(pastBillChoice({ ...src([billLine({ date: "2026-11-15" })]), cycles: [nov] })).toBeNull();
  });
});

describe("cardFor", () => {
  const dishes = () => [
    billLine({ date: "2026-11-15", amount: 300, description: "Paneer Tikka" }),
    billLine({ date: "2026-11-15", amount: 200, description: "Naan" }),
  ];

  it("waits for the answer, then puts the bill in its own cycle", () => {
    const s = src(dishes());
    const asking = cardFor(s);
    expect(asking.cycleChoice).not.toBeNull();
    expect(asking.cycleChosen).toBeNull();
    const own = cardFor(s, "own");
    expect(own.cycleChosen).toBe("own");
    expect(own.groups.map((g) => [g.budgetId, g.itemId, g.total])).toEqual([["b-nov", "nov-groc", 500]]);
  });

  it("puts every line of the bill in this cycle when asked to, keeping the bill date", () => {
    const card = cardFor(src(dishes()), "current");
    expect(card.groups.map((g) => [g.budgetId, g.itemId, g.total])).toEqual([["b-dec", "dec-groc", 500]]);
    expect(card.groups[0].lines.map((l) => l.date)).toEqual(["2026-11-15", "2026-11-15"]);
  });

  it("offers this cycle for a bill from a month with no budget", () => {
    const lines = [billLine({ date: "2026-10-05", amount: 80 })];
    expect(cardFor(src(lines), "own").noBudget).toHaveLength(1);
    expect(cardFor(src(lines), "current").groups[0]).toMatchObject({ budgetId: "b-dec", itemId: "dec-groc" });
  });

  it("builds a statement as before, with nothing to ask", () => {
    const card = cardFor(src(dishes(), "statement"));
    expect(card.cycleChoice).toBeNull();
    expect(card.groups[0].budgetId).toBe("b-nov");
  });
});
