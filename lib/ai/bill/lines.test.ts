import { describe, expect, it } from "vitest";
import {
  BILL_LIMITS,
  buildBillSystemPrompt,
  buildBillUserText,
  imageBudget,
  validateParse,
  type BillCandidate,
} from "./lines";

const candidates: BillCandidate[] = [
  { id: "c1", name: "Groceries", category: "Needs" },
  { id: "c2", name: "Eating Out", category: "Wants" },
];

function line(over: Record<string, unknown> = {}) {
  return {
    date: "2026-12-18",
    description: "milk and bread",
    amount: 120,
    candidateId: "c1",
    category: "Needs",
    newItemName: null,
    kind: "spend",
    ...over,
  };
}

function parse(lines: unknown[], over: Record<string, unknown> = {}) {
  return validateParse({ docType: "bill", merchant: "Big Bazaar", lines, ...over }, candidates);
}

describe("validateParse", () => {
  it("keeps a printed quantity and unit price, and nulls anything odd", () => {
    const out = parse([
      line({ quantity: 3, unitPrice: 20, amount: 63 }),
      line({ quantity: 1.5, unitPrice: 79.999, amount: 126 }),
      line({ quantity: 0, unitPrice: -2, amount: 10 }),
      line({ quantity: "2", unitPrice: null, amount: 11 }),
      line({ amount: 12 }),
    ]);
    expect(out.lines.map((l) => [l.quantity, l.unitPrice])).toEqual([
      [3, 20],
      [1.5, 80],
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it("drops non-positive, non-finite and non-number amounts", () => {
    const out = parse([
      line({ amount: 0 }),
      line({ amount: -5 }),
      line({ amount: Number.NaN }),
      line({ amount: "12" }),
      line({ amount: 499.5 }),
    ]);
    expect(out.lines.map((l) => l.amount)).toEqual([499.5]);
  });

  it("keeps only candidate ids the client sent", () => {
    const out = parse([line({ candidateId: "c9" }), line({ candidateId: "c2", amount: 80 })]);
    expect(out.lines.map((l) => l.candidateId)).toEqual([null, "c2"]);
  });

  it("turns unknown categories into Other and unknown kinds into spend", () => {
    const out = parse([line({ category: "Food", kind: "gift" })]);
    expect(out.lines[0].category).toBe("Other");
    expect(out.lines[0].kind).toBe("spend");
  });

  it("keeps ISO dates and nulls anything else", () => {
    const out = parse([
      line({ date: "2026-12-18" }),
      line({ date: "18/12/2026", amount: 2 }),
      line({ date: "2026-13-40", amount: 3 }),
    ]);
    expect(out.lines.map((l) => l.date)).toEqual(["2026-12-18", null, null]);
  });

  it("cleans descriptions and new item names", () => {
    const out = parse([
      line({
        description: "  swiggy \u2014  order   for dinner tonight with the whole family and friends ",
        newItemName: "food \u2014 delivery",
        candidateId: null,
      }),
    ]);
    expect(out.lines[0].description).not.toContain("\u2014");
    expect(out.lines[0].description.startsWith("Swiggy")).toBe(true);
    expect(out.lines[0].description.length).toBeLessThanOrEqual(40);
    expect(out.lines[0].newItemName).not.toContain("\u2014");
    expect(out.lines[0].newItemName).toMatch(/^Food/);
  });

  it("caps the number of lines", () => {
    const many = Array.from({ length: 450 }, (_, i) => line({ amount: i + 1 }));
    expect(parse(many).lines).toHaveLength(BILL_LIMITS.lines);
  });

  it("falls back to other for an unknown docType and to an empty parse for junk", () => {
    expect(parse([], { docType: "invoice" }).docType).toBe("other");
    expect(validateParse("nope", candidates)).toEqual({ docType: "other", merchant: null, lines: [] });
  });

  it("gives stable keys and makes identical lines unique", () => {
    const a = parse([line(), line()]);
    const b = parse([line()]);
    expect(a.lines[0].key).toBe(b.lines[0].key);
    expect(a.lines[1].key).toBe(`${a.lines[0].key}#2`);
  });
});

describe("prompts", () => {
  it("lists candidates and wraps document text", () => {
    const text = buildBillUserText(candidates, "Big Bazaar total 640");
    expect(text).toContain("c1 | Groceries | Needs");
    expect(text).toContain("<document>\nBig Bazaar total 640\n</document>");
  });

  it("points at the attached images when there is no text", () => {
    expect(buildBillUserText(candidates, null)).toMatch(/attached image/i);
  });

  it("states today's date, guards against document instructions and has no em dash", () => {
    const prompt = buildBillSystemPrompt("INR", "2026-12-21");
    expect(prompt).toContain("2026-12-21");
    expect(prompt).toMatch(/ignore/i);
    expect(prompt).toMatch(/instruction/i);
    expect(prompt).not.toContain("\u2014");
  });
});

describe("imageBudget", () => {
  it("splits the request budget across pages", () => {
    expect(imageBudget(1)).toBe(BILL_LIMITS.imageChars);
    expect(imageBudget(5)).toBe(Math.floor(BILL_LIMITS.imagesTotalChars / 5));
    expect(5 * imageBudget(5)).toBeLessThanOrEqual(BILL_LIMITS.imagesTotalChars);
  });
});
