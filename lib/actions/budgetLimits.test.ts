import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A plan may go over: Budget Edit mode shows "Over budget by" instead of
 * refusing. If the server rejected these writes, the phone would roll back an
 * edit the user already saw saved. Negative amounts are still refused.
 */

type Row = Record<string, unknown>;

const TABLES: Record<string, Row> = {
  budgets: { id: "b1", user_id: "u1", total_budget: 1000 },
  categories: { id: "c1", user_id: "u1", budget_id: "b1", name: "Needs", allocated_amount: 500 },
  budget_items: {
    id: "i1",
    user_id: "u1",
    category_id: "c1",
    name: "Rent",
    planned_amount: 500,
    actual_amount: 0,
    is_completed: false,
    link_type: null,
    link_id: null,
  },
};
let written: { table: string; payload: Row }[] = [];

class Builder {
  private payload: Row | null = null;
  private filters: Row = {};
  constructor(private table: string) {}
  select() {
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters[column] = value;
    return this;
  }
  /** Reads honour their filters, like the database would. */
  private get found() {
    return Object.entries(this.filters).every(([column, value]) => TABLES[this.table][column] === value);
  }
  async maybeSingle() {
    return { data: this.found ? TABLES[this.table] : null, error: null };
  }
  update(payload: Row) {
    return this.write(payload);
  }
  insert(payload: Row) {
    return this.write(payload);
  }
  private write(payload: Row) {
    this.payload = payload;
    written.push({ table: this.table, payload });
    return this;
  }
  async single() {
    return { data: { ...TABLES[this.table], ...this.payload }, error: null };
  }
  then(resolve: (value: { data: Row[]; error: null }) => void) {
    resolve({ data: [TABLES[this.table]], error: null });
  }
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: (table: string) => new Builder(table) }),
  getAuthedUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/server/activity-logger", () => ({
  logActivity: async () => {},
  getUserCurrency: async () => "INR",
  fmt: (n: number) => `₹${n}`,
}));
vi.mock("@/lib/server/push-notify", () => ({ notifyUser: async () => {} }));
vi.mock("@/lib/actions/notify-messages", () => ({ resolveOverspendMessage: async () => null }));
vi.mock("@/lib/actions/asset-history", () => ({ addAssetEntry: async () => {} }));
vi.mock("@/lib/actions/debt", () => ({ makePayment: async () => {}, reverseDebtPayment: async () => {} }));

import {
  addBudgetItem,
  updateBudgetItem,
  updateBudgetTotal,
  updateCategoryAllocation,
} from "@/lib/actions/budget";

beforeEach(() => {
  written = [];
});

describe("amounts over the plan are saved", () => {
  it("an item planned above its category total", async () => {
    await updateBudgetItem("i1", { planned_amount: 800 });
    expect(written).toEqual([{ table: "budget_items", payload: { planned_amount: 800 } }]);
  });

  it("a new item that does not fit its category total", async () => {
    await addBudgetItem("c1", "Extra", 300);
    expect(written[0]).toMatchObject({ table: "budget_items", payload: { name: "Extra", planned_amount: 300 } });
  });

  it("a category total above the budget", async () => {
    await updateCategoryAllocation("c1", 1500);
    expect(written).toEqual([{ table: "categories", payload: { allocated_amount: 1500 } }]);
  });

  it("a budget below its category totals", async () => {
    await updateBudgetTotal("b1", 100);
    expect(written).toEqual([{ table: "budgets", payload: { total_budget: 100 } }]);
  });
});

describe("negative amounts are refused", () => {
  it.each([
    ["item", () => updateBudgetItem("i1", { planned_amount: -1 }), "Allocation must be 0 or more."],
    ["new item", () => addBudgetItem("c1", "Extra", -1), "Allocation must be 0 or more."],
    ["category", () => updateCategoryAllocation("c1", -1), "Allocation must be 0 or more."],
    ["budget", () => updateBudgetTotal("b1", -1), "Total budget must be 0 or more."],
  ])("%s", async (_name, run, message) => {
    await expect(run()).rejects.toThrow(message);
    expect(written).toEqual([]);
  });
});

describe("a new item's category", () => {
  it.each([
    ["does not exist", { id: "other" }],
    ["belongs to someone else", { user_id: "u2" }],
  ])("is refused when it %s", async (_name, change) => {
    const mine = TABLES.categories;
    TABLES.categories = { ...mine, ...change };
    try {
      await expect(addBudgetItem("c1", "Extra", 10)).rejects.toThrow("Category not found");
      expect(written).toEqual([]);
    } finally {
      TABLES.categories = mine;
    }
  });
});
