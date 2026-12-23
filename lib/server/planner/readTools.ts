import type Anthropic from "@anthropic-ai/sdk";
import type { createClient } from "@/lib/supabase/server";
import { resolveServerPeriod, serverBudgetIdForPeriod } from "@/lib/server/budget-period";
import { addDays } from "@/lib/budget/period";
import { getDebtsContext, getNetWorthContext } from "@/lib/actions/ai-chat";
import type { OwnedData } from "@/lib/ai/planner/changes";

/**
 * AI Planner read tools. They run on the server with the user's own
 * Supabase client (RLS) and always filter by the user id too. Every budget,
 * category, item and goal they return is remembered in `ctx.owned`, so a
 * later proposal may only point at data the model actually saw.
 */

export type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export interface ReadCtx {
  supabase: SupabaseClient;
  userId: string;
  today: string;
  owned: OwnedData;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const SPENDS_MAX = 100;
const HISTORY_MAX = 12;

const tool = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): Anthropic.Tool => ({
  name,
  description,
  strict: true,
  input_schema: { type: "object", additionalProperties: false, properties, required },
});

export const READ_TOOLS: Anthropic.Tool[] = [
  tool("get_overview", "This budget cycle at a glance: total, each category's total, spent and left, days left, top items by spend, goal and debt counts.", {}),
  tool(
    "get_cycle",
    "One budget cycle with every category and item (ids, planned, spent). offset 0 is this cycle, -1 the previous, 1 the next.",
    { offset: { type: "integer", description: "From -12 to 1." } },
    ["offset"],
  ),
  tool(
    "search_spends",
    "Logged spends, newest first, with the item each went to. Filter by text (merchant or label), item id and dates (YYYY-MM-DD). Returns up to 100 rows plus the total and count of all matches.",
    {
      query: { type: ["string", "null"] },
      itemId: { type: ["string", "null"] },
      from: { type: ["string", "null"] },
      to: { type: ["string", "null"] },
      limit: { type: ["integer", "null"] },
    },
    ["query", "itemId", "from", "to", "limit"],
  ),
  tool("get_goals", "The user's savings goals with ids, targets and progress.", {}),
  tool("get_debts", "The user's debts and money owed to them.", {}),
  tool("get_net_worth", "The user's assets, liabilities and net worth.", {}),
  tool(
    "get_cycle_history",
    "The last n budget cycles (max 12): budget, spent and per-category spent.",
    { n: { type: "integer", description: "From 1 to 12." } },
    ["n"],
  ),
];

/** Quiet status line shown while a tool runs. */
export const TOOL_STATUS: Record<string, string> = {
  get_overview: "Checking your budget…",
  get_cycle: "Looking at your budget…",
  search_spends: "Looking through your spends…",
  get_goals: "Checking your goals…",
  get_debts: "Checking your debts…",
  get_net_worth: "Checking your net worth…",
  get_cycle_history: "Looking at past months…",
  propose_changes: "Preparing changes…",
};

class ToolInputError extends Error {}

interface CycleData {
  budgetId: string | null;
  month: number;
  year: number;
  start: string;
  end: string;
  total: number;
  categories: {
    id: string;
    name: string;
    total: number;
    allocated: number;
    itemsPlanned: number;
    spent: number;
    items: { id: string; name: string; planned: number; spent: number }[];
  }[];
}

async function cycleAt(ctx: Omit<ReadCtx, "owned">, offset: number): Promise<CycleData> {
  let period = await resolveServerPeriod(ctx.supabase, ctx.userId, ctx.today);
  for (let i = 0; i < Math.abs(offset); i++) {
    const date = offset < 0 ? addDays(period.start, -1) : addDays(period.end, 1);
    period = await resolveServerPeriod(ctx.supabase, ctx.userId, date);
  }
  const budgetId = await serverBudgetIdForPeriod(ctx.supabase, ctx.userId, period, period.start);
  const empty: CycleData = { budgetId, month: period.month, year: period.year, start: period.start, end: period.end, total: 0, categories: [] };
  if (!budgetId) return empty;

  const { data: budget } = await ctx.supabase
    .from("budgets")
    .select("id, total_budget")
    .eq("user_id", ctx.userId)
    .eq("id", budgetId)
    .maybeSingle();
  const { data: cats } = await ctx.supabase
    .from("categories")
    .select("id, name, allocated_amount")
    .eq("user_id", ctx.userId)
    .eq("budget_id", budgetId);
  const catIds = (cats ?? []).map((c) => c.id);
  const { data: items } = catIds.length
    ? await ctx.supabase
        .from("budget_items")
        .select("id, category_id, name, planned_amount, actual_amount")
        .eq("user_id", ctx.userId)
        .in("category_id", catIds)
    : { data: [] as { id: string; category_id: string; name: string; planned_amount: number; actual_amount: number }[] };

  return {
    ...empty,
    total: Number(budget?.total_budget) || 0,
    categories: (cats ?? []).map((c) => {
      const mine = (items ?? []).filter((i) => i.category_id === c.id);
      const planned = mine.reduce((s, i) => s + (Number(i.planned_amount) || 0), 0);
      return {
        id: c.id,
        name: c.name,
        total: Math.max(Number(c.allocated_amount) || 0, planned),
        allocated: Number(c.allocated_amount) || 0,
        itemsPlanned: planned,
        spent: mine.reduce((s, i) => s + (Number(i.actual_amount) || 0), 0),
        items: mine.map((i) => ({ id: i.id, name: i.name, planned: Number(i.planned_amount) || 0, spent: Number(i.actual_amount) || 0 })),
      };
    }),
  };
}

/** Records a cycle's ids in `owned` (with which items already have spends). */
async function remember(ctx: Omit<ReadCtx, "owned">, owned: OwnedData, cycle: CycleData): Promise<void> {
  if (!cycle.budgetId) return;
  const itemIds = cycle.categories.flatMap((c) => c.items.map((i) => i.id));
  const { data: spent } = itemIds.length
    ? await ctx.supabase
        .from("sms_transactions")
        .select("budget_item_id")
        .eq("user_id", ctx.userId)
        .in("budget_item_id", itemIds)
        .limit(5000)
    : { data: [] as { budget_item_id: string | null }[] };
  const withSpends = new Set((spent ?? []).map((s) => s.budget_item_id));
  // "Empty" means no categories at all: "Start from scratch" leaves the four
  // categories with no items, and a new plan must not add a second set.
  owned.budgets[cycle.budgetId] = { month: cycle.month, year: cycle.year, total: cycle.total, empty: cycle.categories.length === 0 };
  for (const c of cycle.categories) {
    owned.categories[c.id] = { budgetId: cycle.budgetId, name: c.name, total: c.total, allocated: c.allocated, itemsPlanned: c.itemsPlanned };
    for (const i of c.items) {
      // Money spent counts even when the ledger row is missing or past the read cap.
      const hasSpends = i.spent > 0 || withSpends.has(i.id);
      owned.items[i.id] = { budgetId: cycle.budgetId, categoryId: c.id, name: i.name, planned: i.planned, hasSpends };
    }
  }
}

export async function loadOwned(ctx: Omit<ReadCtx, "owned">): Promise<OwnedData> {
  const owned: OwnedData = { budgets: {}, categories: {}, items: {}, goals: {}, cycleOffsets: {} };
  const [current, next, goals] = await Promise.all([
    cycleAt(ctx, 0),
    cycleAt(ctx, 1),
    // Goals are assets marked is_goal (see lib/hooks/useGoals.ts).
    ctx.supabase
      .from("assets")
      .select("id, name, target_amount")
      .eq("user_id", ctx.userId)
      .eq("is_goal", true)
      .is("achieved_at", null),
  ]);
  await Promise.all([remember(ctx, owned, current), remember(ctx, owned, next)]);
  if (current.budgetId) owned.cycleOffsets[0] = current.budgetId;
  if (next.budgetId) owned.cycleOffsets[1] = next.budgetId;
  for (const g of goals.data ?? []) owned.goals[g.id] = { name: g.name, target: Number(g.target_amount) || 0 };
  return owned;
}

function obj(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {};
}

function isoOrNull(v: unknown, what: string): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !ISO.test(v)) throw new ToolInputError(`${what} must be YYYY-MM-DD`);
  return v;
}

async function overview(ctx: ReadCtx) {
  const cycle = await cycleAt(ctx, 0);
  await remember(ctx, ctx.owned, cycle);
  const daysLeft = Math.max(
    0,
    Math.round((Date.parse(`${cycle.end}T00:00:00Z`) - Date.parse(`${ctx.today}T00:00:00Z`)) / 86_400_000) + 1,
  );
  const items = cycle.categories.flatMap((c) => c.items.map((i) => ({ ...i, category: c.name })));
  const [goals, debts] = await Promise.all([
    ctx.supabase.from("assets").select("id").eq("user_id", ctx.userId).eq("is_goal", true).is("achieved_at", null),
    ctx.supabase.from("debts").select("id").eq("user_id", ctx.userId),
  ]);
  return {
    cycle: { budgetId: cycle.budgetId, start: cycle.start, end: cycle.end, daysLeft },
    total: cycle.total,
    categories: cycle.categories.map((c) => ({ id: c.id, name: c.name, total: c.total, spent: c.spent, left: c.total - c.spent })),
    topItems: items.sort((a, b) => b.spent - a.spent).slice(0, 5),
    goals: goals.data?.length ?? 0,
    debts: debts.data?.length ?? 0,
  };
}

async function searchSpends(ctx: ReadCtx, input: Record<string, unknown>) {
  const from = isoOrNull(input.from, "from");
  const to = isoOrNull(input.to, "to");
  const limit = Math.min(SPENDS_MAX, Math.max(1, Number(input.limit) || SPENDS_MAX));
  let q = ctx.supabase
    .from("sms_transactions")
    .select("id, amount, occurred_at, label, merchant_normalized, budget_item_id")
    .eq("user_id", ctx.userId)
    .eq("direction", "debit")
    .eq("status", "categorized");
  if (typeof input.itemId === "string" && input.itemId) q = q.eq("budget_item_id", input.itemId);
  if (from) q = q.gte("occurred_at", `${from}T00:00:00`);
  if (to) q = q.lte("occurred_at", `${to}T23:59:59`);
  if (typeof input.query === "string" && input.query.trim()) {
    const term = input.query.trim().replace(/[%,()]/g, " ").slice(0, 60);
    q = q.or(`label.ilike.%${term}%,merchant_normalized.ilike.%${term}%`);
  }
  const { data } = await q.order("occurred_at", { ascending: false }).limit(2000);
  const rows = data ?? [];
  const itemIds = [...new Set(rows.slice(0, limit).map((r) => r.budget_item_id).filter((id): id is string => !!id))];
  const { data: names } = itemIds.length
    ? await ctx.supabase.from("budget_items").select("id, name").eq("user_id", ctx.userId).in("id", itemIds)
    : { data: [] as { id: string; name: string }[] };
  const nameOf = new Map((names ?? []).map((n) => [n.id, n.name]));
  return {
    count: rows.length,
    total: Math.round(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0) * 100) / 100,
    rows: rows.slice(0, limit).map((r) => ({
      date: String(r.occurred_at ?? "").slice(0, 10),
      amount: Number(r.amount) || 0,
      label: r.label ?? r.merchant_normalized ?? null,
      item: r.budget_item_id ? (nameOf.get(r.budget_item_id) ?? null) : null,
    })),
  };
}

async function history(ctx: ReadCtx, n: number) {
  const { data: budgets } = await ctx.supabase
    .from("budgets")
    .select("id, month, year, total_budget, period_start, period_end")
    .eq("user_id", ctx.userId)
    .lte("period_start", ctx.today)
    .order("period_start", { ascending: false })
    .limit(n);
  const ids = (budgets ?? []).map((b) => b.id);
  const { data: cats } = ids.length
    ? await ctx.supabase.from("categories").select("id, budget_id, name").eq("user_id", ctx.userId).in("budget_id", ids)
    : { data: [] as { id: string; budget_id: string; name: string }[] };
  const catIds = (cats ?? []).map((c) => c.id);
  const { data: items } = catIds.length
    ? await ctx.supabase.from("budget_items").select("category_id, actual_amount").eq("user_id", ctx.userId).in("category_id", catIds)
    : { data: [] as { category_id: string; actual_amount: number }[] };
  return {
    cycles: (budgets ?? []).map((b) => {
      const mine = (cats ?? []).filter((c) => c.budget_id === b.id);
      const perCategory = mine.map((c) => ({
        name: c.name,
        spent: (items ?? []).filter((i) => i.category_id === c.id).reduce((s, i) => s + (Number(i.actual_amount) || 0), 0),
      }));
      return {
        start: b.period_start,
        end: b.period_end,
        budget: Number(b.total_budget) || 0,
        spent: perCategory.reduce((s, c) => s + c.spent, 0),
        categories: perCategory,
      };
    }),
  };
}

export async function runReadTool(name: string, input: unknown, ctx: ReadCtx): Promise<{ content: string; isError: boolean }> {
  try {
    const i = obj(input);
    switch (name) {
      case "get_overview":
        return { content: JSON.stringify(await overview(ctx)), isError: false };
      case "get_cycle": {
        const offset = Math.trunc(Number(i.offset));
        if (!Number.isFinite(offset) || offset < -12 || offset > 1) throw new ToolInputError("offset must be between -12 and 1");
        const cycle = await cycleAt(ctx, offset);
        await remember(ctx, ctx.owned, cycle);
        return { content: JSON.stringify(cycle), isError: false };
      }
      case "search_spends":
        return { content: JSON.stringify(await searchSpends(ctx, i)), isError: false };
      case "get_goals": {
        // Ids so goal changes can be proposed; progress text from the shared context builder.
        const { data } = await ctx.supabase
          .from("assets")
          .select("id, name, value, target_amount")
          .eq("user_id", ctx.userId)
          .eq("is_goal", true)
          .is("achieved_at", null);
        for (const g of data ?? []) ctx.owned.goals[g.id] = { name: g.name, target: Number(g.target_amount) || 0 };
        const goals = (data ?? []).map((g) => ({ id: g.id, name: g.name, saved: Number(g.value) || 0, target: Number(g.target_amount) || 0 }));
        return { content: JSON.stringify({ goals }), isError: false };
      }
      case "get_debts":
        return { content: await getDebtsContext(), isError: false };
      case "get_net_worth":
        return { content: await getNetWorthContext(), isError: false };
      case "get_cycle_history": {
        const n = Math.min(HISTORY_MAX, Math.max(1, Math.trunc(Number(i.n)) || 3));
        return { content: JSON.stringify(await history(ctx, n)), isError: false };
      }
      default:
        return { content: `Unknown tool ${name}`, isError: true };
    }
  } catch (error) {
    if (error instanceof ToolInputError) return { content: error.message, isError: true };
    console.error("[planner] read tool failed", name, error instanceof Error ? error.message : error);
    return { content: "That lookup failed. Try a different question.", isError: true };
  }
}
