import { describe, expect, it } from "vitest";
import { buildCard } from "./group";
import { resolveLines } from "./resolve";
import type { LedgerMatch } from "./dedupe";
import { billLine, candidates, dec, nov } from "./testFixtures";
import type { BillLine, BillParse } from "./lines";
import { UPLOAD_NOTE_MAX, uploadMessage, uploadNote } from "./summary";

function card(lines: BillLine[], matches = new Map<string, LedgerMatch>(), docType: BillParse["docType"] = "statement") {
  const parse: BillParse = { docType, merchant: "Test Bank", lines };
  return buildCard(parse, resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1), matches);
}

describe("uploadNote", () => {
  it("describes the rows, their payments and what was set apart", () => {
    const logged = billLine({ amount: 500 });
    const note = uploadNote(
      card(
        [
          billLine({ date: "2026-12-02", amount: 123.41, description: "Swiggy order" }),
          billLine({ date: "2026-12-05", amount: 87.13, description: "Zepto" }),
          billLine({ date: "2026-12-06", amount: 97.29, candidateId: null, newItemName: "Cabs", category: "Wants" }),
          billLine({ kind: "card_bill", amount: 5000 }),
          billLine({ date: "2026-10-04", amount: 40 }),
          logged,
        ],
        new Map<string, LedgerMatch>([[logged.key, { kind: "logged", rowIds: ["r1"] }]]),
      ),
    );
    expect(note).toMatch(/^\[I uploaded a bank statement from Test Bank, 2026-10-04 to 2026-12-10\./);
    expect(note).toContain("- Groceries (December budget): 2 payments, 210.54");
    expect(note).toContain("  2026-12-02 Swiggy order 123.41");
    expect(note).toContain("- new item Cabs (December budget): 1 payment, 97.29");
    expect(note).toContain("Already logged before: 1 debit, 500.");
    expect(note).toContain("Not logged: 1 line, 5000 (card bill payment).");
    expect(note).toContain("No budget for October 2026: 1 line, 40.");
    expect(note.endsWith("]")).toBe(true);
    expect(note).not.toContain("\u2014");
  });

  it("calls a bill a bill", () => {
    expect(uploadNote(card([billLine({ amount: 10 })], new Map(), "bill"))).toMatch(/^\[I uploaded a bill from Test Bank, dated 2026-12-10\./);
  });

  it("stays inside one chat message on a long statement", () => {
    const lines = Array.from({ length: 300 }, (_, i) => billLine({ amount: i + 1, description: `Merchant number ${i}` }));
    const note = uploadNote(card(lines));
    expect(note.length).toBeLessThanOrEqual(UPLOAD_NOTE_MAX);
    expect(note).toMatch(/\(and \d+ more lines\)/);
    expect(note.endsWith("]")).toBe(true);
  });
});

describe("uploadMessage", () => {
  it("only speaks for a document that was read", () => {
    const base = { name: "b.jpg", kind: "image" as const, size: 1 };
    expect(uploadMessage({ ...base, status: "done", note: "[x]" })).toBe("[x]");
    expect(uploadMessage({ ...base, status: "reading", note: null })).toBe("");
    expect(uploadMessage({ ...base, status: "failed", note: null })).toBe("");
  });
});
