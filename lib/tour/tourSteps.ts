import type { DriveStep } from "driver.js";
import type { TourPage } from "./types";

export const TOUR_STEPS: Record<TourPage, DriveStep[]> = {
  dashboard: [
    {
      element: "#dashboard-budget-summary",
      popover: {
        title: "Your budget",
        description:
          "How much is left to spend this cycle, how many days are left, and whether you're on track, spending fast or over.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#dashboard-budget-progress",
      popover: {
        title: "Spending gauge",
        description:
          "The arc fills as you spend. Green is on track, amber means you're spending faster than the cycle, red means you're over.",
        side: "bottom",
        align: "center",
      },
    },
    {
      element: "#dashboard-quick-spend",
      popover: {
        title: "Quick Logger",
        description:
          "Log a cash spend in two taps - enter the amount, then pick the budget item it belongs to. You can create a new item on the spot.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#dashboard-category-tiles",
      popover: {
        title: "Categories",
        description:
          "Each ring shows how much of that category is left this cycle. Tap one to log a spend straight into it.",
        side: "top",
        align: "start",
      },
    },
    {
      element: '.tab-bar a[href="/wealth"]',
      popover: {
        title: "Net worth and goals",
        description:
          "Your assets, debts, net worth and savings goals live in the Wealth tab.",
        side: "top",
        align: "center",
      },
    },
  ],

  budget: [
    {
      element: "#budget-hero-section",
      popover: {
        title: "Your Plan",
        description:
          "Your budget for this cycle and how much of it is not assigned to an item yet. Tap the budget amount to change it.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#budget-spend-meter",
      popover: {
        title: "Assigned",
        description:
          "Fills as you give your budget to items. Red means you have assigned more than your budget.",
        side: "top",
        align: "start",
      },
    },
    {
      element: "#budget-categories-header",
      popover: {
        title: "Categories",
        description:
          "Swipe through your categories. The ring shows how much is left. Tap a card to see its items (rent, groceries, Netflix) below.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#budget-category-row-0",
      popover: {
        title: "Category Card",
        description:
          "What you've spent in this category and what's left. Red means over budget. Tap an item below to see its spends.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#add-category-inline",
      popover: {
        title: "Edit",
        description:
          "Plan the cycle: change item amounts, add or remove items, add categories, or tap a category name to rename it. Tap Done when you're finished.",
        side: "bottom",
        align: "end",
      },
    },
  ],

  goals: [
    {
      element: "#goals-hero",
      popover: {
        title: "Saved toward goals",
        description:
          "Everything you've put aside across your active goals, and how far that is toward their combined targets. Goals count as assets in your net worth.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#goals-list-header",
      popover: {
        title: "Active & Achieved",
        description:
          "Active goals you're still saving for, and the ones you've already reached.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#goals-goal-row-0",
      popover: {
        title: "A goal",
        description:
          "How much you've saved, what's left and a progress bar. Tap it to add savings, edit the target or mark it achieved.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#wealth-add",
      popover: {
        title: "Add a goal",
        description:
          "Create a new savings goal: a name, a target, and anything you've already saved.",
        side: "bottom",
        align: "end",
      },
    },
  ],

  debt: [
    {
      element: "#debt-hero-section",
      popover: {
        title: "Total outstanding",
        description:
          "The total you still owe across all active debts (money you've lent out isn't included). It goes down as you log payments.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#debt-progress-ruler",
      popover: {
        title: "Payoff progress",
        description:
          "How much of all your debts combined has been paid off. Aim to fill the bar.",
        side: "top",
        align: "start",
      },
    },
    {
      element: "#debt-tabs",
      popover: {
        title: "Active & Closed",
        description:
          "Active: debts you're still paying off. Closed: fully paid debts, kept for history.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#debt-row-0",
      popover: {
        title: "A debt",
        description:
          "What you've paid, what's left and a progress bar. Tap it to log a payment, edit it or close it.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#wealth-add",
      popover: {
        title: "Add a debt",
        description:
          "Track a new loan, EMI or card balance. Money friends owe you lives under Friends owe you.",
        side: "bottom",
        align: "end",
      },
    },
  ],

  "net-worth": [
    {
      element: "#net-worth-hero",
      popover: {
        title: "Your net worth",
        description:
          "Everything you own minus everything you owe, with how much it changed this month.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#net-worth-chart-section",
      popover: {
        title: "Wealth trend",
        description:
          "Your net worth month by month, built from your asset updates. A rising line means you're building wealth.",
        side: "top",
        align: "start",
      },
    },
    {
      element: "#net-worth-distribution-section",
      popover: {
        title: "Assets and liabilities",
        description:
          "What you own and what you owe, the two halves of your net worth.",
        side: "top",
        align: "start",
      },
    },
    {
      element: "#net-worth-assets-section",
      popover: {
        title: "Holdings",
        description:
          "Each asset with its share of what you own; goals are grouped into one row. Tap an asset to add funds, withdraw or update its value.",
        side: "top",
        align: "start",
      },
    },
    {
      element: "#wealth-add",
      popover: {
        title: "Add an asset",
        description:
          "Track a new asset: a bank account, investments, gold, a vehicle. Set its value now and update it over time.",
        side: "bottom",
        align: "end",
      },
    },
  ],

  activity: [
    {
      element: "#activity-category-chips",
      popover: {
        title: "Filter by Type",
        description:
          "Show only budget actions, net worth changes, goal updates, or debt payments. 'All' shows everything in chronological order.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#activity-log-list",
      popover: {
        title: "Your Financial Timeline",
        description:
          "Every action you take in the app is recorded here - adding a category, logging a payment, updating a goal. Grouped by date, newest first.",
        side: "top",
        align: "start",
      },
    },
    {
      element: "#activity-first-item",
      popover: {
        title: "Activity Entry",
        description:
          "Tap any entry to see full details including what changed, the category, and the exact timestamp. Use this as your audit trail.",
        side: "bottom",
        align: "start",
      },
    },
  ],

  sms: [
    {
      element: "#sms-tabs",
      popover: {
        title: "Pending & Allocated",
        description:
          "Pending holds transactions read from your bank/UPI SMS that haven't been filed yet. Allocated shows the ones you've already dropped into a budget category.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#sms-list",
      popover: {
        title: "Allocate a spend",
        description:
          "Each pending transaction shows the amount and merchant. Pick a budget item to file it - the spend then counts against that category automatically.",
        side: "top",
        align: "start",
      },
    },
  ],

  transactions: [
    {
      element: "#transactions-filters",
      popover: {
        title: "Find any spend",
        description:
          "Search by name, or narrow by month and budget item. Everything you've spent - from SMS or logged by hand - lives here in one searchable list.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#transactions-source",
      popover: {
        title: "Filter by source",
        description:
          "Switch between auto-captured SMS spends, manual logs, or all of them together.",
        side: "bottom",
        align: "start",
      },
    },
  ],

  reports: [
    {
      element: "#reports-month",
      popover: {
        title: "Pick a month",
        description:
          "Step back and forth through months to see how each one went. Reports are built from your budget and the spends filed against it.",
        side: "bottom",
        align: "start",
      },
    },
    {
      element: "#reports-summary",
      popover: {
        title: "Where your money went",
        description:
          "A category-by-category breakdown of planned vs actual spend for the month, so you can see what stayed on track and what didn't.",
        side: "top",
        align: "start",
      },
    },
  ],
};
