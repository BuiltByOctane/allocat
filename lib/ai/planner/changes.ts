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
import { FIXED_CATEGORIES, fixedCategory } from "@/lib/budget/fixedCategories";

const FIXED_NAMES = FIXED_CATEGORIES.map((f) => f.name);

/** `display`: what the change touches, in words, for the card (filled by validateChangeSet). */
export type Change = (
  | { type: "set_budget_total"; budgetId: string; amount: number; before?: number }
  | { type: "set_category_total"; categoryId: string; amount: number; before?: number; restore?: number }
  | { type: "add_item"; budgetId: string; categoryId: string; name: string; planned: number }
  | { type: "update_item"; itemId: string; name?: string; planned?: number; before?: { name: string; planned: number } }
  | { type: "delete_item"; itemId: string; before?: { name: string; planned: number; categoryId: string; budgetId: string } }
  | {
      type: "move_money";
      from: { categoryId?: string; itemId?: string };
      to: { categoryId?: string; itemId?: string };
      amount: number;
      before?: { from: number; to: number };
      /** Own allocations / planned amounts to put back on Undo. */
      restore?: { from: number; to: number };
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
  /** Set on the phone when the user edited the proposal in the review sheet. */
  edited?: boolean;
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
  /** total = max(allocated, itemsPlanned), what the app shows; allocated = the category's own amount. */
  categories: Record<string, { budgetId: string; name: string; total: number; allocated: number; itemsPlanned: number }>;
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
    "Show the user a card of changes to their budget or goals. Nothing changes until they tap Apply, so never say a change was made. Group related changes into one card. Use only ids returned by the read tools. Set every field; use null for fields a change type does not use. Rules: a category's total can't go below what its items plan; money moved out of a category must come from room its items don't use; categories can't add up to more than the budget total, so raise the budget total first in the same card when needed. AlloCat has exactly four fixed categories: Needs, Wants, Savings, Other. Never create, rename or invent a category; put every item under one of these four.",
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
                  name: {
                    type: "string",
                    enum: [...FIXED_NAMES],
                    description: "One of the four fixed categories. There are no others.",
                  },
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

/** A side's own amount: a category's allocation, or an item's planned amount. */
function sideOwn(side: { categoryId?: string; itemId?: string }, owned: OwnedData): number {
  return side.itemId ? owned.items[side.itemId].planned : owned.categories[side.categoryId!].allocated;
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
      return {
        type: "set_category_total",
        categoryId,
        amount: amount(raw.amount, "amount", { allowZero: true }),
        before: c.total,
        restore: c.allocated,
      };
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
      const restore = { from: sideOwn(from, owned), to: sideOwn(to, owned) };
      return { type: "move_money", from, to, amount: amt, before, restore };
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
      // AlloCat has only the four fixed categories: a plan always gets all
      // four, in order, and the model may only put items under them.
      let items = 0;
      const byName = new Map(
        FIXED_NAMES.map((n) => [n, { name: n as string, total: 0, items: [] as { name: string; planned: number }[] }]),
      );
      for (const cat of raw.categories as unknown[]) {
        const c = (cat ?? {}) as Record<string, unknown>;
        const label = name(c.name, "category name");
        const fixed = fixedCategory(label);
        if (!fixed) {
          throw new Invalid(
            `"${label}" is not a category. AlloCat has only ${FIXED_NAMES.join(", ")}; put its items under one of these`,
          );
        }
        const list = Array.isArray(c.items) ? c.items : [];
        items += list.length;
        const into = byName.get(fixed.name)!;
        into.total += amount(c.total, "category total", { allowZero: true });
        for (const i of list) {
          const it = (i ?? {}) as Record<string, unknown>;
          into.items.push({ name: name(it.name, "item name"), planned: amount(it.planned, "planned", { allowZero: true }) });
        }
      }
      const categories = [...byName.values()];
      if (items > PLANNER_LIMITS.planItems) throw new Invalid("too many items in one plan");
      const total = amount(raw.total, "total", { allowZero: true });
      const sum = categories.reduce((s, c) => s + c.total, 0);
      if (total > 0 && sum > total + 0.005) throw new Invalid("the categories add up to more than the plan total");
      return { type: "plan_cycle", offset: raw.offset, total, categories };
    }
    default:
      throw new Invalid(`unknown change type ${String(raw.type)}`);
  }
}

/**
 * Plays the card forward on a copy of the user's numbers and enforces the
 * server's budget rules (lib/actions/budget.ts), so a card never looks
 * applied on the phone and is then refused by the server:
 *  - a category's total can't go below what its items plan;
 *  - money leaves a category only from room its items don't use, and leaves
 *    an item only up to its planned amount;
 *  - items that outgrow their category grow it (as Apply will), and the
 *    categories may not end up above the budget total when the card raised them.
 */
function simulate(changes: Change[], owned: OwnedData): void {
  const budgets = Object.fromEntries(Object.entries(owned.budgets).map(([k, v]) => [k, { total: v.total }]));
  const cats = Object.fromEntries(
    Object.entries(owned.categories).map(([k, v]) => [k, { budgetId: v.budgetId, allocated: v.allocated, itemsPlanned: v.itemsPlanned }]),
  );
  const items = Object.fromEntries(Object.entries(owned.items).map(([k, v]) => [k, { categoryId: v.categoryId, planned: v.planned }]));
  const touched = new Set<string>();
  const grow = (catId: string, delta: number) => {
    const c = cats[catId];
    c.itemsPlanned += delta;
    if (c.itemsPlanned > c.allocated) c.allocated = c.itemsPlanned;
    touched.add(c.budgetId);
  };
  const sumOf = (budgetId: string, from: typeof cats) =>
    Object.values(from)
      .filter((c) => c.budgetId === budgetId)
      .reduce((s, c) => s + Math.max(c.allocated, c.itemsPlanned), 0);
  const startSums = Object.fromEntries(Object.keys(budgets).map((b) => [b, sumOf(b, cats)]));

  for (const c of changes) {
    switch (c.type) {
      case "set_budget_total":
        budgets[c.budgetId].total = c.amount;
        break;
      case "set_category_total": {
        const cat = cats[c.categoryId];
        if (c.amount + 0.005 < cat.itemsPlanned) {
          throw new Invalid(`${owned.categories[c.categoryId].name} can't go below what its items plan (${cat.itemsPlanned})`);
        }
        cat.allocated = c.amount;
        touched.add(cat.budgetId);
        break;
      }
      case "add_item":
        grow(c.categoryId, c.planned);
        break;
      case "update_item":
        if (c.planned !== undefined) {
          const it = items[c.itemId];
          grow(it.categoryId, c.planned - it.planned);
          it.planned = c.planned;
        }
        break;
      case "delete_item": {
        const it = items[c.itemId];
        cats[it.categoryId].itemsPlanned -= it.planned;
        it.planned = 0;
        break;
      }
      case "move_money": {
        if (c.from.itemId) {
          const it = items[c.from.itemId];
          if (c.amount > it.planned + 0.005) throw new Invalid("can't move more than the item plans");
          it.planned -= c.amount;
          cats[it.categoryId].itemsPlanned -= c.amount;
        } else {
          const cat = cats[c.from.categoryId!];
          const room = cat.allocated - cat.itemsPlanned;
          if (c.amount > room + 0.005) {
            throw new Invalid(
              `${owned.categories[c.from.categoryId!].name} has only ${Math.max(0, room)} not given to items; move money out of its items instead`,
            );
          }
          cat.allocated -= c.amount;
          touched.add(cat.budgetId);
        }
        if (c.to.itemId) {
          const it = items[c.to.itemId];
          it.planned += c.amount;
          grow(it.categoryId, c.amount);
        } else {
          cats[c.to.categoryId!].allocated += c.amount;
          touched.add(cats[c.to.categoryId!].budgetId);
        }
        break;
      }
      default:
        break;
    }
  }

  for (const b of touched) {
    const sum = sumOf(b, cats);
    if (sum > budgets[b].total + 0.005 && sum > startSums[b] + 0.005) {
      throw new Invalid("the categories would add up to more than the budget total; raise the budget total first in the same card");
    }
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
    simulate(changes, owned);
    return { ok: true, card: { title, changes } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}
