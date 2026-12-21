import { describe, expect, it } from "vitest";
import { buildSystemPrompt, buildUserMessage, SPENDS_SCHEMA, validateSpends, type VoiceCandidateItem } from "./spends";

const items: VoiceCandidateItem[] = [
  { id: "i1", name: "Groceries", category: "Needs" },
  { id: "i2", name: "Eating out", category: "Wants" },
];

describe("validateSpends", () => {
  it("keeps a valid spend matched to a sent item", () => {
    const out = validateSpends({ spends: [{ name: "Coffee", amount: 240, itemId: "i2", category: "Wants" }] }, items);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ name: "Coffee", amount: 240, itemId: "i2", category: "Wants" });
    expect(out[0].key).toBeTruthy();
  });

  it("unmatches an item id that was not sent", () => {
    const out = validateSpends({ spends: [{ name: "Vet", amount: 800, itemId: "zz", category: "Needs" }] }, items);
    expect(out[0].itemId).toBeNull();
  });

  it("drops zero, negative, string and NaN amounts", () => {
    const out = validateSpends(
      {
        spends: [
          { name: "A", amount: 0, itemId: null, category: "Needs" },
          { name: "B", amount: -5, itemId: null, category: "Needs" },
          { name: "C", amount: "240", itemId: null, category: "Needs" },
          { name: "D", amount: Number.NaN, itemId: null, category: "Needs" },
        ],
      },
      items,
    );
    expect(out).toEqual([]);
  });

  it("turns an unknown category into Other", () => {
    const out = validateSpends({ spends: [{ name: "Snacks", amount: 50, itemId: null, category: "Food" }] }, items);
    expect(out[0].category).toBe("Other");
  });

  it("cleans the name: trims, Title Case, 40 chars max, no em dash", () => {
    const out = validateSpends(
      { spends: [{ name: "  metro \u2014 card top up and a very long tail of words here  ", amount: 90, itemId: null, category: "Needs" }] },
      items,
    );
    expect(out[0].name.startsWith("Metro, Card Top Up")).toBe(true);
    expect(out[0].name.length).toBeLessThanOrEqual(40);
    expect(out[0].name).not.toContain("\u2014");
  });

  it("drops a spend with no name", () => {
    expect(validateSpends({ spends: [{ name: "  ", amount: 10, itemId: null, category: "Needs" }] }, items)).toEqual([]);
  });

  it("returns nothing for a malformed result", () => {
    expect(validateSpends(null, items)).toEqual([]);
    expect(validateSpends({ nope: 1 }, items)).toEqual([]);
    expect(validateSpends({ spends: "x" }, items)).toEqual([]);
  });

  it("gives the same key to the same name and amount", () => {
    const a = validateSpends({ spends: [{ name: "coffee", amount: 240, itemId: null, category: "Wants" }] }, items);
    const b = validateSpends({ spends: [{ name: "Coffee", amount: 240, itemId: "i2", category: "Wants" }] }, items);
    expect(a[0].key).toBe(b[0].key);
  });
});

describe("prompts", () => {
  it("system prompt names the currency, Indian numbers and ignoring instructions, with no em dash", () => {
    const p = buildSystemPrompt("INR");
    expect(p).toContain("INR");
    expect(p).toContain("lakh");
    expect(p.toLowerCase()).toContain("ignore");
    expect(p).not.toContain("\u2014");
  });

  it("user message wraps the transcript and lists items as id | name | category", () => {
    const m = buildUserMessage("240 on coffee", items, [{ name: "Metro", amount: 90 }]);
    expect(m).toContain("<transcript>\n240 on coffee\n</transcript>");
    expect(m).toContain("i1 | Groceries | Needs");
    expect(m).toContain("Metro");
  });

  it("user message says which language they spoke, unless auto", () => {
    expect(buildUserMessage("auto 50", items, [], "ml").startsWith("The user spoke Malayalam.")).toBe(true);
    expect(buildUserMessage("auto 50", items, [], "auto")).not.toContain("The user spoke");
    expect(buildUserMessage("auto 50", items, [])).not.toContain("The user spoke");
  });

  it("schema allows only the spends list", () => {
    expect(SPENDS_SCHEMA).toMatchObject({ type: "object", additionalProperties: false, required: ["spends"] });
  });
});
