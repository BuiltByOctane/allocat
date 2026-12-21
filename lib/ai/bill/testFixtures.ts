import type { BillCandidate, BillLine } from "./lines";
import type { CycleItems } from "./resolve";

export const candidates: BillCandidate[] = [
  { id: "c1", name: "Groceries", category: "Needs" },
  { id: "c2", name: "SIP", category: "Savings" },
  { id: "c3", name: "Car Loan", category: "Needs" },
];

export const nov: CycleItems = {
  budgetId: "b-nov",
  month: 11,
  year: 2026,
  start: "2026-11-01",
  end: "2026-11-30",
  items: [{ id: "nov-groc", name: "Groceries", categoryId: "nov-needs", categoryName: "Needs" }],
  categories: [{ id: "nov-needs", name: "Needs" }],
};

export const dec: CycleItems = {
  budgetId: "b-dec",
  month: 12,
  year: 2026,
  start: "2026-12-01",
  end: "2026-12-31",
  items: [
    { id: "dec-groc", name: "Groceries", categoryId: "dec-needs", categoryName: "Needs" },
    { id: "dec-sip", name: "SIP", categoryId: "dec-sav", categoryName: "Savings" },
  ],
  categories: [
    { id: "dec-needs", name: "Needs" },
    { id: "dec-sav", name: "Savings" },
  ],
};

let n = 0;
export function billLine(over: Partial<BillLine> = {}): BillLine {
  n += 1;
  return {
    key: `k${n}`,
    date: "2026-12-10",
    description: "Big Bazaar",
    amount: 100,
    candidateId: "c1",
    category: "Needs",
    newItemName: null,
    kind: "spend",
    ...over,
  };
}
