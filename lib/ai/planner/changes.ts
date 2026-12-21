/**
 * AI Planner: the changes Claude may propose, and the server-side check on
 * every proposal. The model is never trusted: ids must belong to data the
 * server read for this user, amounts must be sane, deletes are limited, and
 * each change carries a `before` snapshot so the card can show before -> after
 * and Undo can restore it. Nothing here writes; the phone applies a card.
 * Spec: docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md (Part 2).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { cleanName } from "@/lib/ai/voice/spends";

/** `display`: what the change touches, in words, for the card (filled by validateChangeSet). */
export type Change = (
  | { type: "set_budget_total"; budgetId: string; amount: number; before?: number }
  | { type: "set_category_total"; categoryId: string; amount: number; before?: number }
  | { type: "add_item"; budgetId: string; categoryId: string; name: string; planned: number }
  | { type: "update_item"; itemId: string; name?: string; planned?: number; before?: { name: string; planned: number } }
  | { type: "delete_item"; itemId: string; before?: { name: string; planned: number; categoryId: string; budgetId: string } }
  | {
      type: "move_money";
      from: { categoryId?: string; itemId?: string };
      to: { categoryId?: string; itemId?: string };
      amount: number;
      before?: { from: number; to: number };
    }
  | { type: "log_spend"; itemId: string; amount: number; date: string; label: string }
  | { type: "add_goal"; name: string; target: number }
  | { type: "update_goal"; goalId: string; name?: string; target?: number; before?: { name: string; target: number } }
  | {
      type: "plan_cycle";
      offset: 0 | 1;
      total: number;
      categories: { name: string; total: number; items: { name: string; planned: number }[] }[];
    }
) & { display?: string };

export interface ChangeCard {
  id: string;
  title: string;
  changes: Change[];
}

export interface AppliedChange {
  change: Change;
  created?: { itemId?: string; goalId?: string; txnId?: string; budgetId?: string };
}

export type CheckResult = { change: Change; status: "ok" } | { change: Change; status: "skip"; reason: string };

export type CardState =
  | { status: "ready" }
  | { status: "applying" }
  | { status: "applied"; applied: AppliedChange[]; skipped: CheckResult[] }
  | { status: "partial"; applied: AppliedChange[]; error: string }
  | { status: "undoing" }
  | { status: "undone" };

/** What the server read for this user; proposals may only reference these ids. */
export interface OwnedData {
  budgets: Record<string, { month: number; year: number; total: number; empty: boolean }>;
  categories: Record<string, { budgetId: string; name: string; total: number }>;
  items: Record<string, { budgetId: string; categoryId: string; name: string; planned: number; hasSpends: boolean }>;
  goals: Record<string, { name: string; target: number }>;
  cycleOffsets: { 0?: string; 1?: string };
}

export const PLANNER_LIMITS = { changes: 40, deletes: 5, planItems: 60, maxAmount: 1_000_000_000 } as const;

const TYPES = [
  "set_budget_total",
  "set_category_total",
  "add_item",
  "update_item",
  "delete_item",
  "move_money",
  "log_spend",
  "add_goal",
  "update_goal",
  "plan_cycle",
] as const;

const nullable = (type: string) => ({ type: [type, "null"] });

export const PROPOSE_CHANGES_TOOL: Anthropic.Tool = {
  name: "propose_changes",
  description:
    "Show the user a card of changes to their budget or goals. Nothing changes until they tap Apply, so never say a change was made. Group related changes into one card. Use only ids returned by the read tools. Set every field; use null for fields a change type does not use.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "changes"],
    properties: {
      title: { type: "string", description: "Short card title, like \"Move ₹2,000 to Savings\"." },
      changes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "type", "budgetId", "categoryId", "itemId", "goalId", "name", "amount", "planned", "target", "date",
            "label", "fromCategoryId", "fromItemId", "toCategoryId", "toItemId", "offset", "total", "categories",
          ],
          properties: {
            type: { type: "string", enum: [...TYPES] },
            budgetId: nullable("string"),
            categoryId: nullable("string"),
            itemId: nullable("string"),
            goalId: nullable("string"),
            name: nullable("string"),
            amount: nullable("number"),
            planned: nullable("number"),
            target: nullable("number"),
            date: { ...nullable("string"), description: "YYYY-MM-DD, for log_spend." },
            label: nullable("string"),
            fromCategoryId: nullable("string"),
            fromItemId: nullable("string"),
            toCategoryId: nullable("string"),
            toItemId: nullable("string"),
            offset: { ...nullable("integer"), description: "plan_cycle: 0 this cycle, 1 next cycle." },
            total: nullable("number"),
            categories: {
              type: ["array", "null"],
              items: {
                type: "object",
                additionalProperties: false,
                required: ["name", "total", "items"],
                properties: {
                  name: { type: "string" },
                  total: { type: "number" },
                  items: {
                    type: "array",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["name", "planned"],
                      properties: { name: { type: "string" }, planned: { type: "number" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

class Invalid extends Error {}

function amount(v: unknown, what: string, opts: { allowZero: boolean }): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Invalid(`${what} must be a number`);
  if (v < 0 || (!opts.allowZero && v === 0)) throw new Invalid(`${what} must be more than 0`);
  if (v >= PLANNER_LIMITS.maxAmount) throw new Invalid(`${what} is too large`);
  return Math.round(v * 100) / 100;
}

function name(v: unknown, what: string): string {
  const n = typeof v === "string" ? cleanName(v) : "";
  if (!n) throw new Invalid(`${what} is missing`);
  return n;
}

function owns<T>(map: Record<string, T>, id: unknown, what: string): [string, T] {
  if (typeof id !== "string" || !map[id]) throw new Invalid(`unknown ${what} ${String(id)}`);
  return [id, map[id]];
}

function sideTotal(side: { categoryId?: string; itemId?: string }, owned: OwnedData): number {
  return side.itemId ? owned.items[side.itemId].planned : owned.categories[side.categoryId!].total;
}

function side(catId: unknown, itemId: unknown, owned: OwnedData, what: string): { categoryId?: string; itemId?: string } {
  const hasCat = typeof catId === "string";
  const hasItem = typeof itemId === "string";
  if (hasCat === hasItem) throw new Invalid(`${what} needs a category or an item`);
  if (hasItem) return { itemId: owns(owned.items, itemId, "item")[0] };
  return { categoryId: owns(owned.categories, catId, "category")[0] };
}

function one(raw: Record<string, unknown>, owned: OwnedData): Change {
  switch (raw.type) {
    case "set_budget_total": {
      const [budgetId, b] = owns(owned.budgets, raw.budgetId, "budget");
      return { type: "set_budget_total", budgetId, amount: amount(raw.amount, "amount", { allowZero: true }), before: b.total };
    }
    case "set_category_total": {
      const [categoryId, c] = owns(owned.categories, raw.categoryId, "category");
      return { type: "set_category_total", categoryId, amount: amount(raw.amount, "amount", { allowZero: true }), before: c.total };
    }
    case "add_item": {
      const [budgetId] = owns(owned.budgets, raw.budgetId, "budget");
      const [categoryId, c] = owns(owned.categories, raw.categoryId, "category");
      if (c.budgetId !== budgetId) throw new Invalid(`category ${categoryId} is not in budget ${budgetId}`);
      return { type: "add_item", budgetId, categoryId, name: name(raw.name, "item name"), planned: amount(raw.planned ?? 0, "planned", { allowZero: true }) };
    }
    case "update_item": {
      const [itemId, it] = owns(owned.items, raw.itemId, "item");
      const out: Change = { type: "update_item", itemId, before: { name: it.name, planned: it.planned } };
      if (raw.name != null) out.name = name(raw.name, "item name");
      if (raw.planned != null) out.planned = amount(raw.planned, "planned", { allowZero: true });
      if (out.name === undefined && out.planned === undefined) throw new Invalid("update_item changes nothing");
      return out;
    }
    case "delete_item": {
      const [itemId, it] = owns(owned.items, raw.itemId, "item");
      if (it.hasSpends) throw new Invalid(`${it.name} has spends and can't be deleted`);
      return { type: "delete_item", itemId, before: { name: it.name, planned: it.planned, categoryId: it.categoryId, budgetId: it.budgetId } };
    }
    case "move_money": {
      const from = side(raw.fromCategoryId, raw.fromItemId, owned, "move_money source");
      const to = side(raw.toCategoryId, raw.toItemId, owned, "move_money target");
      const amt = amount(raw.amount, "amount", { allowZero: false });
      const before = { from: sideTotal(from, owned), to: sideTotal(to, owned) };
      if (amt > before.from) throw new Invalid("can't move more than the source holds");
      return { type: "move_money", from, to, amount: amt, before };
    }
    case "log_spend": {
      const [itemId] = owns(owned.items, raw.itemId, "item");
      if (typeof raw.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) throw new Invalid("date must be YYYY-MM-DD");
      return { type: "log_spend", itemId, amount: amount(raw.amount, "amount", { allowZero: false }), date: raw.date, label: name(raw.label, "label") };
    }
    case "add_goal":
      return { type: "add_goal", name: name(raw.name, "goal name"), target: amount(raw.target, "target", { allowZero: false }) };
    case "update_goal": {
      const [goalId, g] = owns(owned.goals, raw.goalId, "goal");
      const out: Change = { type: "update_goal", goalId, before: { name: g.name, target: g.target } };
      if (raw.name != null) out.name = name(raw.name, "goal name");
      if (raw.target != null) out.target = amount(raw.target, "target", { allowZero: false });
      if (out.name === undefined && out.target === undefined) throw new Invalid("update_goal changes nothing");
      return out;
    }
    case "plan_cycle": {
      if (raw.offset !== 0 && raw.offset !== 1) throw new Invalid("plan_cycle offset must be 0 or 1");
      const existing = owned.cycleOffsets[raw.offset];
      if (existing && !owned.budgets[existing]?.empty) throw new Invalid("that cycle already has a plan; change its items instead");
      if (!Array.isArray(raw.categories)) throw new Invalid("plan_cycle needs categories");
      let items = 0;
      const categories = raw.categories.map((cat: unknown) => {
        const c = (cat ?? {}) as Record<string, unknown>;
        const list = Array.isArray(c.items) ? c.items : [];
        items += list.length;
        return {
          name: name(c.name, "category name"),
          total: amount(c.total, "category total", { allowZero: true }),
          items: list.map((i: unknown) => {
            const it = (i ?? {}) as Record<string, unknown>;
            return { name: name(it.name, "item name"), planned: amount(it.planned, "planned", { allowZero: true }) };
          }),
        };
      });
      if (items > PLANNER_LIMITS.planItems) throw new Invalid("too many items in one plan");
      return { type: "plan_cycle", offset: raw.offset, total: amount(raw.total, "total", { allowZero: true }), categories };
    }
    default:
      throw new Invalid(`unknown change type ${String(raw.type)}`);
  }
}

function sideName(side: { categoryId?: string; itemId?: string }, owned: OwnedData): string {
  return side.itemId ? owned.items[side.itemId].name : owned.categories[side.categoryId!].name;
}

function displayOf(c: Change, owned: OwnedData): string {
  switch (c.type) {
    case "set_budget_total":
      return "Budget";
    case "set_category_total":
      return owned.categories[c.categoryId].name;
    case "add_item":
      return owned.categories[c.categoryId].name;
    case "update_item":
    case "delete_item":
      return owned.items[c.itemId].name;
    case "move_money":
      return `${sideName(c.from, owned)} → ${sideName(c.to, owned)}`;
    case "log_spend":
      return owned.items[c.itemId].name;
    case "add_goal":
      return c.name;
    case "update_goal":
      return owned.goals[c.goalId].name;
    case "plan_cycle":
      return c.offset === 1 ? "Next cycle" : "This cycle";
  }
}

export function validateChangeSet(
  raw: unknown,
  owned: OwnedData,
): { ok: true; card: Omit<ChangeCard, "id"> } | { ok: false; error: string } {
  try {
    const r = (raw ?? {}) as Record<string, unknown>;
    const title = typeof r.title === "string" ? cleanName(r.title) : "";
    if (!title) throw new Invalid("title is missing");
    if (!Array.isArray(r.changes) || r.changes.length === 0) throw new Invalid("changes are missing");
    if (r.changes.length > PLANNER_LIMITS.changes) throw new Invalid(`at most ${PLANNER_LIMITS.changes} changes per card`);
    const changes = r.changes.map((c) => {
      const change = one((c ?? {}) as Record<string, unknown>, owned);
      return { ...change, display: displayOf(change, owned) };
    });
    if (changes.filter((c) => c.type === "delete_item").length > PLANNER_LIMITS.deletes) {
      throw new Invalid(`at most ${PLANNER_LIMITS.deletes} deletes per card`);
    }
    return { ok: true, card: { title, changes } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}
