// Sample Home data for the dev-only /dev/festive preview.
export const mockDashboardData = {
  budget: {
    id: "mock-budget-apr-2026",
    totalBudget: 80000,
    spent: 42500,
    remaining: 37500,
  },
  categories: [
    { id: "mock-cat-1", name: "Food & Groceries", icon: "🛒" },
    { id: "mock-cat-2", name: "Rent", icon: "🏠" },
    { id: "mock-cat-3", name: "Entertainment", icon: "🎬" },
    { id: "mock-cat-4", name: "Investments", icon: "📈" },
  ],
  items: [
    { id: "mock-item-1", name: "Rent", emoji: "🏠", categoryId: "mock-cat-2", planned: 25000, actual: 25000 },
    { id: "mock-item-2", name: "Groceries", emoji: "🛒", categoryId: "mock-cat-1", planned: 12000, actual: 8200 },
    { id: "mock-item-3", name: "Mutual Funds", emoji: "📈", categoryId: "mock-cat-4", planned: 20000, actual: 5100 },
    { id: "mock-item-4", name: "Dining Out", emoji: "🍽️", categoryId: "mock-cat-3", planned: 3000, actual: 3400 },
    { id: "mock-item-5", name: "Streaming", emoji: "🎬", categoryId: "mock-cat-3", planned: 2000, actual: 1650 },
  ],
  goals: [
    {
      id: "mock-goal-1",
      name: "Emergency Fund",
      icon: "🛡️",
      current_amount: 180000,
      target_amount: 500000,
    },
    {
      id: "mock-goal-2",
      name: "Home Down Payment",
      icon: "🏡",
      current_amount: 450000,
      target_amount: 2500000,
    },
    {
      id: "mock-goal-3",
      name: "Vacation Fund",
      icon: "✈️",
      current_amount: 85000,
      target_amount: 200000,
    },
  ],
  netWorthHistory: [
    { net_worth: 3800000, snapshot_date: "2025-05-31" },
    { net_worth: 3920000, snapshot_date: "2025-06-30" },
    { net_worth: 3980000, snapshot_date: "2025-07-31" },
    { net_worth: 4050000, snapshot_date: "2025-08-31" },
    { net_worth: 4110000, snapshot_date: "2025-09-30" },
    { net_worth: 4200000, snapshot_date: "2025-10-31" },
    { net_worth: 4180000, snapshot_date: "2025-11-30" },
    { net_worth: 4265000, snapshot_date: "2025-12-31" },
    { net_worth: 4310000, snapshot_date: "2026-01-31" },
    { net_worth: 4380000, snapshot_date: "2026-02-28" },
    { net_worth: 4420000, snapshot_date: "2026-03-31" },
    { net_worth: 4510000, snapshot_date: "2026-04-30" },
  ],
};

// ── Budget ─────────────────────────────────────────────────────────────────────
