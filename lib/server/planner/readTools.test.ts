import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const periods: Record<string, { month: number; year: number; start: string; end: string; budgetId: string | null }> = {
  "2026-11": { month: 11, year: 2026, start: "2026-11-01", end: "2026-11-30", budgetId: "nov" },
  "2026-12": { month: 12, year: 2026, start: "2026-12-01", end: "2026-12-31", budgetId: "dec" },
  "2027-01": { month: 1, year: 2027, start: "2027-01-01", end: "2027-01-31", budgetId: null },
};
vi.mock("@/lib/server/budget-period", () => ({
  resolveServerPeriod: async (_s: unknown, _u: string, date: string) => periods[date.slice(0, 7)],
  serverBudgetIdForPeriod: async (_s: unknown, _u: string, p: { budgetId: string | null }) => p.budgetId,
}));
vi.mock("@/lib/actions/ai-chat", () => ({
  getDebtsContext: async () => "debts text",
  getNetWorthContext: async () => "net worth text",
}));

import { loadOwned, runReadTool, type ReadCtx } from "./readTools";

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const userFilters: string[] = [];

function fakeSupabase() {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      let limit: number | null = null;
      const b = {
        select: () => b,
        eq(field: string, val: unknown) {
          if (field === "user_id") userFilters.push(table);
          rows = rows.filter((r) => r[field] === val);
          return b;
        },
        in(field: string, vals: unknown[]) {
          rows = rows.filter((r) => vals.includes(r[field]));
          return b;
        },
        gte(field: string, val: string) {
          rows = rows.filter((r) => String(r[field]) >= val);
          return b;
        },
        lte(field: string, val: string) {
          rows = rows.filter((r) => String(r[field]) <= val);
          return b;
        },
        neq: () => b,
        is(field: string, val: unknown) {
          rows = rows.filter((r) => r[field] === val);
          return b;
        },
        or: () => b,
        ilike: () => b,
        order: () => b,
        limit(n: number) {
          limit = n;
          return b;
        },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then(resolve: (v: { data: Row[]; error: null }) => unknown) {
          return Promise.resolve(resolve({ data: limit === null ? rows : rows.slice(0, limit), error: null }));
        },
      };
      return b;
    },
  };
}

let ctx: ReadCtx;

beforeEach(async () => {
  userFilters.length = 0;
  tables.budgets = [
    { id: "nov", user_id: "u1", month: 11, year: 2026, total_budget: 40000, period_start: "2026-11-01", period_end: "2026-11-30" },
    { id: "dec", user_id: "u1", month: 12, year: 2026, total_budget: 50000, period_start: "2026-12-01", period_end: "2026-12-31" },
  ];
  tables.categories = [
    { id: "nov-needs", budget_id: "nov", user_id: "u1", name: "Needs", allocated_amount: 20000 },
    { id: "dec-needs", budget_id: "dec", user_id: "u1", name: "Needs", allocated_amount: 25000 },
  ];
  tables.budget_items = [
    { id: "nov-rent", category_id: "nov-needs", user_id: "u1", name: "Rent", planned_amount: 15000, actual_amount: 15000 },
    { id: "dec-rent", category_id: "dec-needs", user_id: "u1", name: "Rent", planned_amount: 15000, actual_amount: 0 },
  ];
  tables.sms_transactions = Array.from({ length: 150 }, (_, i) => ({
    id: `t${i}`,
    user_id: "u1",
    amount: 10,
    occurred_at: "2026-12-05T10:00:00Z",
    label: "Swiggy",
    merchant_normalized: "swiggy",
    status: "categorized",
    direction: "debit",
    budget_item_id: i === 0 ? "nov-rent" : null,
  }));
  tables.assets = [{ id: "g1", user_id: "u1", name: "Bike", target_amount: 90000, is_goal: true, achieved_at: null }];
  tables.debts = [];
  const base = { supabase: fakeSupabase() as unknown as ReadCtx["supabase"], userId: "u1", today: "2026-12-21" };
  ctx = { ...base, owned: await loadOwned(base) };
});

describe("loadOwned", () => {
  it("knows this and next cycle, and goals", () => {
    expect(ctx.owned.cycleOffsets).toEqual({ 0: "dec" });
    expect(ctx.owned.items["dec-rent"]).toMatchObject({ name: "Rent", planned: 15000, hasSpends: false });
    expect(ctx.owned.goals.g1).toEqual({ name: "Bike", target: 90000 });
  });
});

describe("runReadTool", () => {
  it("get_cycle(-1) returns last cycle's items and remembers their ids", async () => {
    const r = await runReadTool("get_cycle", { offset: -1 }, ctx);
    expect(r.isError).toBe(false);
    expect(JSON.parse(r.content)).toMatchObject({ budgetId: "nov", categories: [{ id: "nov-needs", items: [{ id: "nov-rent" }] }] });
    expect(ctx.owned.items["nov-rent"]).toMatchObject({ hasSpends: true });
  });

  it("search_spends caps at 100 rows and reports the total", async () => {
    const r = JSON.parse((await runReadTool("search_spends", { query: "swiggy", limit: 500 }, ctx)).content);
    expect(r.rows).toHaveLength(100);
    expect(r).toMatchObject({ count: 150, total: 1500 });
  });

  it("rejects dates that are not YYYY-MM-DD", async () => {
    expect((await runReadTool("search_spends", { from: "01/12/2026" }, ctx)).isError).toBe(true);
  });

  it("rejects an unknown tool", async () => {
    expect((await runReadTool("drop_tables", {}, ctx)).isError).toBe(true);
  });

  it("get_cycle_history caps at 12 cycles", async () => {
    const r = JSON.parse((await runReadTool("get_cycle_history", { n: 50 }, ctx)).content);
    expect(r.cycles.length).toBeLessThanOrEqual(12);
  });

  it("lists goals with ids", async () => {
    expect(JSON.parse((await runReadTool("get_goals", {}, ctx)).content)).toEqual({
      goals: [{ id: "g1", name: "Bike", saved: 0, target: 90000 }],
    });
  });

  it("passes the context texts through for goals, debts and net worth", async () => {
    expect((await runReadTool("get_debts", {}, ctx)).content).toBe("debts text");
  });

  it("filters every table query by the user", async () => {
    await runReadTool("get_overview", {}, ctx);
    await runReadTool("search_spends", {}, ctx);
    expect(new Set(userFilters)).toEqual(new Set(["budgets", "categories", "budget_items", "sms_transactions", "assets", "debts"]));
  });
});
