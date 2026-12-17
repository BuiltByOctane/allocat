"use client";

import { useQuery } from "@tanstack/react-query";
import { Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { getDB } from "@/lib/db";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { comparePeriods } from "@/lib/budget/carry";

export interface MonthOption {
  /** "<year>-<month>" — the URL label of a budget cycle. */
  value: string;
  label: string;
}

interface CycleStatus {
  /** Has categories or a total (anything set up). */
  hasBudget: boolean;
  /** Has items or a total (something planned). */
  planned: boolean;
  spent: number;
}

/** Per-label status of every stored budget, from IDB (sheet rows only). */
async function readCycleStatus(): Promise<Map<string, CycleStatus>> {
  const db = getDB();
  const [budgets, categories, items] = await Promise.all([
    db.budgets.toArray(),
    db.categories.toArray(),
    db.budget_items.toArray(),
  ]);
  const budgetOfCategory = new Map(categories.map((c) => [c.id, c.budget_id]));
  const perBudget = new Map<string, { categories: number; items: number; spent: number }>();
  for (const b of budgets) perBudget.set(b.id, { categories: 0, items: 0, spent: 0 });
  for (const c of categories) {
    const entry = perBudget.get(c.budget_id);
    if (entry) entry.categories += 1;
  }
  for (const i of items) {
    const entry = perBudget.get(budgetOfCategory.get(i.category_id) ?? "");
    if (!entry) continue;
    entry.items += 1;
    entry.spent += Number(i.actual_amount) || 0;
  }
  const out = new Map<string, CycleStatus>();
  for (const b of budgets) {
    const entry = perBudget.get(b.id)!;
    const total = Number(b.total_budget) || 0;
    out.set(`${b.year}-${b.month}`, {
      hasBudget: entry.categories > 0 || total > 0,
      planned: entry.items > 0 || total > 0,
      spent: entry.spent,
    });
  }
  return out;
}

const parse = (value: string) => {
  const [year, month] = value.split("-").map(Number);
  return { year, month };
};

/**
 * Month sheet (allocat-design budget.html #month-sheet): the cycle window,
 * newest first, each with its status — "This month", "Planned"/"Not planned"
 * ahead, "<amount> spent"/"No budget" behind. The only way to switch cycles.
 */
export function BudgetMonthSheet({
  open,
  onOpenChange,
  options,
  currentValue,
  viewedValue,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: MonthOption[];
  /** The cycle containing today. */
  currentValue: string;
  viewedValue: string;
  onPick: (month: number, year: number) => void;
}) {
  const fmt = useFormatCurrency();
  const { data: status } = useQuery({
    queryKey: ["budgetMonthStatus"],
    queryFn: readCycleStatus,
    enabled: open,
    staleTime: 0,
  });
  const current = parse(currentValue);

  function statusOf(value: string): string {
    if (value === currentValue) return "This month";
    const s = status?.get(value);
    if (comparePeriods(parse(value), current) > 0) return s?.planned ? "Planned" : "Not planned";
    return s?.hasBudget ? `${fmt(s.spent)} spent` : "No budget";
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Choose month" className="month-sheet">
      <ul className="list list--flush month-list">
        {[...options].reverse().map((option) => (
          <li key={option.value}>
            <button
              type="button"
              className="row month-row"
              aria-current={option.value === currentValue}
              onClick={() => {
                const { month, year } = parse(option.value);
                onPick(month, year);
              }}
            >
              <span className="row-body">
                <span className="row-title">{option.label}</span>
              </span>
              <span className="row-value">{status || option.value === currentValue ? statusOf(option.value) : ""}</span>
              {option.value === viewedValue && <Icon name="solar:check-read-linear" className="month-check" />}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
