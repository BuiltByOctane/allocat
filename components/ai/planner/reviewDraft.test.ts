import { describe, expect, it } from "vitest";
import type { ChangeCard } from "@/lib/ai/planner/changes";
import { buildCard, fieldKey, fieldsOf, initialDraft } from "./reviewDraft";

const toInput = (n: number) => String(n);
const parse = (t: string) => (t.trim() === "" ? NaN : Number(t.replace(/,/g, "")));

const card: ChangeCard = {
  id: "c1",
  title: "Tidy up",
  changes: [
    { type: "set_budget_total", budgetId: "b1", amount: 50000, before: 45000 },
    { type: "add_item", budgetId: "b1", categoryId: "k1", name: "Gym", planned: 1500, display: "Needs" },
    { type: "delete_item", itemId: "i9", before: { name: "Old", planned: 200, categoryId: "k1", budgetId: "b1" } },
  ],
};

describe("reviewDraft", () => {
  it("lists editable fields per change type", () => {
    expect(fieldsOf(card.changes[0]).map((f) => f.path.join("."))).toEqual(["amount"]);
    expect(fieldsOf(card.changes[1]).map((f) => f.path.join("."))).toEqual(["name", "planned"]);
    expect(fieldsOf(card.changes[2])).toEqual([]);
  });

  it("returns the same card when nothing was edited", () => {
    const res = buildCard(card, initialDraft(card, toInput), parse);
    expect(res).toMatchObject({ ok: true, edited: false, count: 3 });
    if (res.ok) expect(res.card).toBe(card);
  });

  it("applies edits and drops unticked changes, keeping ids and before", () => {
    const draft = initialDraft(card, toInput);
    draft.values[fieldKey(0, ["amount"])] = "52,000";
    draft.values[fieldKey(1, ["name"])] = "  Gym membership ";
    draft.include[2] = false;
    const res = buildCard(card, draft, parse);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.edited).toBe(true);
    expect(res.count).toBe(2);
    expect(res.card.changes[0]).toMatchObject({ type: "set_budget_total", budgetId: "b1", amount: 52000, before: 45000 });
    expect(res.card.changes[1]).toMatchObject({ name: "Gym membership", planned: 1500, categoryId: "k1" });
    // The original card is untouched.
    expect(card.changes[0]).toMatchObject({ amount: 50000 });
  });

  it("refuses empty names and non-positive amounts", () => {
    const draft = initialDraft(card, toInput);
    draft.values[fieldKey(0, ["amount"])] = "0";
    draft.values[fieldKey(1, ["name"])] = "   ";
    draft.values[fieldKey(1, ["planned"])] = "0";
    const res = buildCard(card, draft, parse);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(Object.keys(res.errors).sort()).toEqual([fieldKey(0, ["amount"]), fieldKey(1, ["name"])].sort());
  });

  it("checks a plan's categories against its total and items", () => {
    const plan: ChangeCard = {
      id: "p",
      title: "Plan",
      changes: [
        {
          type: "plan_cycle",
          offset: 1,
          total: 1000,
          categories: [{ name: "Needs", total: 600, items: [{ name: "Rent", planned: 500 }] }],
        },
      ],
    };
    const draft = initialDraft(plan, toInput);
    draft.values[fieldKey(0, ["categories", 0, "items", 0, "planned"])] = "700";
    draft.values[fieldKey(0, ["total"])] = "500";
    const res = buildCard(plan, draft, parse);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors["0"]).toMatch(/more than the budget total/);
    expect(res.errors[fieldKey(0, ["categories", 0, "total"])]).toMatch(/Items plan more/);
  });
});
