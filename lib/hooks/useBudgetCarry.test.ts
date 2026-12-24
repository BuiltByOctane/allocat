import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Copying a plan runs in one IndexedDB transaction. The browser refuses any
 * table that was not named when the transaction opened, so this stub does too:
 * without that, a missing table only shows up on a user's phone.
 */

type Row = Record<string, unknown>;

let scope: Set<string> | null = null;

function table(name: string, key: string, seed: Row[]) {
  const rows = [...seed];
  const open = () => {
    if (scope && !scope.has(name)) throw new Error(`NotFoundError: ${name} is not in the transaction`);
    return rows;
  };
  const query = (match: (row: Row) => boolean) => ({
    first: async () => open().find(match),
    toArray: async () => open().filter(match),
    count: async () => open().filter(match).length,
  });
  return {
    name,
    get: async (id: string) => open().find((r) => r[key] === id),
    toArray: async () => [...open()],
    add: async (row: Row) => void open().push(row),
    put: async (row: Row) => void open().push(row),
    update: async (id: string, patch: Row) => void Object.assign(open().find((r) => r[key] === id)!, patch),
    where: (field: string) => ({
      equals: (value: unknown) =>
        field === "[month+year]"
          ? query((r) => r.month === (value as number[])[0] && r.year === (value as number[])[1])
          : query((r) => r[field] === value),
    }),
  };
}

let db: Record<string, ReturnType<typeof table>> & { transaction: unknown };
const enqueue = vi.fn(async () => {});

vi.mock("@/lib/db", () => ({ getDB: () => db }));
vi.mock("@/lib/hooks/useSync", () => ({ useEnqueue: () => enqueue }));
vi.mock("@/lib/sms/ingestClient", () => ({ reapplyRulesToPending: async () => {} }));
vi.mock("@/lib/sms/nativeMirror", () => ({ pushSmsMirrorToNative: async () => {} }));
vi.mock("@/lib/hooks/useBudget", () => ({ budgetKey: () => [] }));
vi.mock("@/lib/hooks/useDashboard", () => ({ DASHBOARD_KEY: [] }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: () => {} }),
  useMutation: (options: unknown) => options,
  useQuery: () => ({}),
}));

import { useCarryBudget } from "@/lib/hooks/useBudgetCarry";

const november = {
  id: "nov",
  month: 11,
  year: 2026,
  total_budget: 75000,
  period_start: "2026-11-25",
  period_end: "2026-12-24",
};

function seed(budgets: Row[]) {
  const tables = {
    profiles: table("profiles", "id", [{ id: "u", budget_start_day: 25 }]),
    budgets: table("budgets", "id", budgets),
    categories: table("categories", "id", [{ id: "c", budget_id: "nov", name: "Needs", allocated_amount: 18000 }]),
    budget_items: table("budget_items", "id", [{ id: "i", category_id: "c", name: "Rent", planned_amount: 18000 }]),
    sync_meta: table("sync_meta", "table", []),
  };
  db = {
    ...tables,
    transaction: async (_mode: string, names: { name: string }[], run: () => Promise<unknown>) => {
      scope = new Set(names.map((t) => t.name));
      try {
        return await run();
      } finally {
        scope = null;
      }
    },
  } as unknown as typeof db;
}

function copyToDecember() {
  // eslint-disable-next-line react-hooks/rules-of-hooks -- React Query is stubbed: this is a plain call
  const { mutationFn } = useCarryBudget() as unknown as {
    mutationFn: (vars: { month: number; year: number; auto: boolean }) => Promise<{ carried: boolean }>;
  };
  return mutationFn({ month: 12, year: 2026, auto: false });
}

beforeEach(() => enqueue.mockClear());

describe("useCarryBudget", () => {
  it("copies into a month that has no budget row yet, on the user's own start day", async () => {
    seed([november]);
    expect(await copyToDecember()).toMatchObject({ carried: true });
    const december = (await db.budgets.toArray()).find((b) => b.month === 12);
    expect(december).toMatchObject({ total_budget: 75000, period_start: "2026-12-25", period_end: "2027-01-24" });
    expect((await db.budget_items.toArray()).map((i) => i.name)).toEqual(["Rent", "Rent"]);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("copies into an empty budget row", async () => {
    seed([november, { id: "dec", month: 12, year: 2026, total_budget: 0 }]);
    expect(await copyToDecember()).toMatchObject({ carried: true });
    expect((await db.budgets.get("dec"))?.total_budget).toBe(75000);
  });
});
