# Budget Edit Tiles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Budget Edit screen with category tiles whose totals follow or grow with their items, and use it for new months.

**Architecture:** All total rules live in one pure, tested module. The Edit UI moves out of the 1,200-line `BudgetPage.tsx` into its own component, which keeps its state by category key and writes through the existing mutation hooks. Three server limits that would reject these edits are removed.

**Tech Stack:** Next.js 16, React 19, Dexie, TanStack Query 5, Vitest, kit CSS.

**Spec:** `docs/superpowers/specs/2026-12-24-budget-edit-tiles-design.md`

## Global Constraints

- The Budget view (hero, chart, not-assigned pill, category cards, item rows, empty-month choices) must not change.
- Only kit colour tokens; light and dark. Solar icons as string literals. Never `tabular-nums`. No em dash character anywhere.
- Currency only through `useFormatCurrency`; amount text only through `lib/budget/amountInput.ts`.
- Writes only through existing hooks in `lib/hooks/useBudget.ts`. No migration, no new sync operation.
- Tap targets at least 44px. Motion off under `prefers-reduced-motion`.
- Undo window: 5 seconds. Hint limits: 10% of the item's plan and 0.5% of last cycle's budget.
- **Before Task 1:** `BudgetPage.tsx`, `budget.css`, `useBudgetEdits.ts` and `CategoryRing.tsx` hold someone else's uncommitted work. That work must be committed by its owner first. Then branch from it. Never stage files this plan does not name.

## Review Focus

- A new item's temporary id becomes real while the user types in that row: the field keeps focus and text (Task 3).
- Two items with the same name in one category: editing or deleting one leaves the other alone (Task 1).
- Edit opened before a category's items have loaded: its saved total must not be mistaken for a typed one (Task 3).
- Leaving by tab tap or Android back within the Undo window: the delete is saved, not lost (Task 4).
- Decimal amounts such as 0.1 + 0.2: no phantom badge or "not given" line (Task 1).

---

### Task 1: Total rules

**Files:**
- Create: `lib/budget/editPlan.ts`
- Test: `lib/budget/editPlan.test.ts`

**Interfaces:**
- Produces:
  - `type TypedTotal = number | null`
  - `initialTyped(allocated: number, itemsSum: number): TypedTotal`
  - `resolveTotal(typed: TypedTotal, itemsSum: number): { total: number; raisedBy: number; unplanned: number }`
  - `typedFromInput(value: number): TypedTotal`
  - `stableKeys(names: string[]): string[]` (trimmed lower-case name plus `#0`, `#1` per repeat)

- [ ] **Step 1: Write the failing tests**

```ts
it("follows the items when nothing was typed", () => {
  expect(resolveTotal(null, 25000)).toEqual({ total: 25000, raisedBy: 0, unplanned: 0 });
  expect(resolveTotal(null, 18000).total).toBe(18000);
});
it("keeps a typed total that has room", () => {
  expect(resolveTotal(30000, 25000)).toEqual({ total: 30000, raisedBy: 0, unplanned: 5000 });
});
it("grows a typed total and reports by how much, then falls back", () => {
  expect(resolveTotal(30000, 32500)).toEqual({ total: 32500, raisedBy: 2500, unplanned: 0 });
  expect(resolveTotal(30000, 28000).total).toBe(30000);
});
it("ignores float noise", () => {
  expect(resolveTotal(0.3, 0.1 + 0.2)).toEqual({ total: 0.3, raisedBy: 0, unplanned: 0 });
});
it("treats 0 or cleared as not typed", () => {
  expect(typedFromInput(0)).toBeNull();
  expect(typedFromInput(500)).toBe(500);
});
it("reads a saved total as typed only when it is above the items", () => {
  expect(initialTyped(30000, 25000)).toBe(30000);
  expect(initialTyped(25000, 25000)).toBeNull();
  expect(initialTyped(0, 25000)).toBeNull();
});
it("keeps repeated names apart", () => {
  expect(stableKeys(["Rent", "Gym", "rent "])).toEqual(["rent#0", "gym#0", "rent#1"]);
});
```

- [ ] **Step 2:** Run `npx vitest run lib/budget/editPlan.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement the functions. Round sums and differences to 2 decimals before comparing.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(budget): category total rules for Edit mode`

### Task 2: Let the server accept these edits

**Files:**
- Modify: `lib/actions/budget.ts` (`updateBudgetTotal`, `updateCategoryAllocation`, `addBudgetItem`, `updateBudgetItem`)
- Test: `lib/actions/budgetLimits.test.ts`

**Interfaces:**
- Produces: the four actions keep their signatures and stop throwing for "over" amounts.

- [ ] **Step 1: Write failing tests** with `vi.mock` for `@/lib/supabase/server`, `@/lib/server/activity-logger` and whatever else the module imports that needs a server. The fake Supabase client returns a budget of 1000, one category with `allocated_amount` 500 and one item planned at 500. Assert each resolves:
  - `updateBudgetItem("i1", { planned_amount: 800 })`
  - `addBudgetItem("c1", "Extra", 300)`
  - `updateCategoryAllocation("c1", 1500)`
  - `updateBudgetTotal("b1", 100)`

  Also assert -1 still rejects for all four, with today's messages.
- [ ] **Step 2:** Run `npx vitest run lib/actions/budgetLimits.test.ts`. Expected: the four "over" cases FAIL with "Items exceed", "This exceeds the total budget" and "can't be lower than".
- [ ] **Step 3:** Remove the three limits, then delete `validateBudgetAllocationChange`, `getBudgetAllocationContext`, `validateItemAllocationChange` and `getItemAllocationContext`, which nothing else uses. Keep the negative and ownership checks.
- [ ] **Step 4:** Run the test, `npx tsc --noEmit` and `npx eslint lib/actions/budget.ts` together. Expected: PASS, no new errors.
- [ ] **Step 5:** Commit: `fix(budget): stop rejecting over-budget category and item amounts`

### Task 3: The tiles editor

**Files:**
- Create: `components/budget/edit/BudgetEditor.tsx` (screen and state)
- Create: `components/budget/edit/parts.tsx` (`EditHero`, `PinnedLine`, `CategoryTiles`, `TotalRow`, `ItemEditRow`)
- Modify: `components/budget/BudgetPage.tsx` (render the editor, delete the old Edit state and markup)
- Modify: `app/kit/screens/budget.css`

**Interfaces:**
- Consumes: Task 1 functions; `SwipeRow`; `categoryPaint` from `CategoryRing.tsx`.
- Produces:

```ts
export interface EditorCategory {
  id: string; durableId: string; name: string; icon: string | null; allocated: number;
  items: BudgetItemRow[]; loaded: boolean; paint: ReturnType<typeof categoryPaint>;
}
export function BudgetEditor(props: {
  budgetId: string; month: number; year: number; monthLabel: string;
  totalBudget: number; categories: EditorCategory[]; initialCategoryId: string | null;
  onSaveTotal: (total: number) => void; totalError: string | null;
  onDone: () => void;
}): React.JSX.Element
```

- [ ] **Step 1: State.** Key categories and items by `stableKeys`, not by id, for state and for React keys. Hold `typed`, amount texts, new rows, the selected category and the open row. Set `typed[key]` with `initialTyped` once per category, the first time it is `loaded`; until then show its saved total and disable its fields.
- [ ] **Step 2: Layout** in the spec's order. Tiles are buttons with `aria-pressed` in a 4-column grid. Reuse the `is-budget-editing` class on `<html>`, which hides the tab bar and the carry banner.
- [ ] **Step 3: Pinned line.** An `IntersectionObserver` on the hero shows it once the hero is off screen. Do not react to focus: `KeyboardInset` already scrolls the focused field into view.
- [ ] **Step 4: Total row.** While focused, show the raw text and no badge. On blur, `typedFromInput`, then show the `resolveTotal` total. Badge text is `+${fmt(raisedBy)}` in a `role="status"` element labelled "Total raised by {amount} to fit items".
- [ ] **Step 5: Saving.** On an item's blur, a new row's commit or the total's blur, save the item, then save the category total with `useUpdateCategoryAllocation` when `resolveTotal(...).total` differs from the last total saved in this session. Calculate from the values just typed, not from refetched data. Done blurs the active field, waits for pending writes, then calls `onDone`.
- [ ] **Step 6: BudgetPage.** Replace the Edit branch with `<BudgetEditor>`. Skip the "Item 1" seeding effect while editing, or typing a total into an empty category would create an item under the user's hands. Remove unused imports.
- [ ] **Step 7: CSS.** Add the new classes and delete `.budget-edit-bar*`, `.budget-edit-tabs` and `.budget-edit-total`. Keep `.ios-amount*`, `.ios-edit-row`, `.budget-remove`, `.budget-name-input` and `.budget-add*`: the item page and onboarding use them.
- [ ] **Step 8: Check in the browser preview** (375px, light and dark) with a test account:
  - Items 18000 + 7000, no total typed: total and tile read 25,000.
  - Type total 30000, then raise items to 32500: badge `+₹2,500`, total 32,500. Lower an item by 5000: total 30,000, badge gone.
  - Category totals above the budget: red "Over budget by", and the values survive a reload once synced.
  - Offline: add an item, start typing in its amount, go online. Focus and text stay.
  - The Budget view looks the same as before the change.
- [ ] **Step 9:** Run `npx vitest run`, `npx tsc --noEmit` and `npx eslint components/budget` together. Expected: no new failures.
- [ ] **Step 10:** Commit: `feat(budget): category tiles in Edit mode`

### Task 4: Delete with Undo

**Files:**
- Create: `lib/budget/pendingDelete.ts`
- Test: `lib/budget/pendingDelete.test.ts`
- Create: `components/budget/edit/DeleteUi.tsx` (`UndoBar`, `DeleteSpentSheet`)
- Modify: `components/budget/edit/BudgetEditor.tsx`, `app/kit/screens/budget.css`

**Interfaces:**
- Produces: `createPendingDelete<T>(commit: (item: T) => void, ms = 5000): { start(item: T): void; undo(): T | null; flush(): void }`

- [ ] **Step 1: Write failing tests** with fake timers:
  - `start(a)`, advance 4999ms: not committed. Advance 1ms: committed once with `a`.
  - `start(a)`, `undo()` returns `a`; nothing is ever committed.
  - `start(a)`, `start(b)`: `a` is committed at once, `b` waits.
  - `start(a)`, `flush()`, `flush()`: committed exactly once.
- [ ] **Step 2:** Run `npx vitest run lib/budget/pendingDelete.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement it, run again. Expected: PASS.
- [ ] **Step 4: Wire it up.** A pending item is hidden and left out of `sum` at once. Commit deletes the item and saves the category total. Call `flush()` on Done, on unmount, and on `visibilitychange` to hidden; the tab host hides screens with `<Activity>`, whose effect cleanup covers a tab tap.
- [ ] **Step 5: Spent items.** When `item.actual > 0`, open the confirm sheet (kit `Sheet`) with the spec's exact title and text. Its Delete goes through the same pending delete.
- [ ] **Step 6: Check in the preview:** minus then Delete then Undo restores the row and total; Delete then tapping another tab removes the item for good; an item with spends asks first; a typed total is unchanged by a delete.
- [ ] **Step 7:** Commit: `feat(budget): undo for deleted items in Edit mode`

### Task 5: New month

**Files:**
- Create: `lib/budget/lastCycleHints.ts`
- Test: `lib/budget/lastCycleHints.test.ts`
- Create: `components/budget/edit/NewMonth.tsx` (`TotalStep`, `SuggestionChips`)
- Create: `lib/hooks/useLastCycleHints.ts`
- Modify: `components/budget/edit/BudgetEditor.tsx`, `components/budget/BudgetPage.tsx`, `lib/budget/editPlan.ts`, `lib/budget/editPlan.test.ts`

**Interfaces:**
- Consumes: `useCarrySource`, `useCarryMarker`, `STARTER_ITEMS`, `OTHER_SUGGESTIONS`.
- Produces:
  - `interface HintItem { id: string; name: string; category: string; templateItemId: string | null; planned: number; actual: number }`
  - `lastCycleHints(current: HintItem[], previous: HintItem[], previousBudget: number): Record<string, number>` (current item id to last cycle's spend)
  - `suggestionsFor(category: string, usedNames: string[]): string[]` in `editPlan.ts`
  - `useLastCycleHints(budgetId, month, year): { label: string; hints: Record<string, number> } | null`

- [ ] **Step 1: Write failing tests.** With a previous budget of 75000:
  - Shopping 4000 planned, 4650 spent: hinted. Entertainment 2500 planned, 1100 spent: hinted.
  - Groceries 7000 planned, 6800 spent (under 10%): not hinted. Snacks 500 planned, 700 spent (under 375): not hinted.
  - An item matches by `templateItemId` even when renamed; otherwise by name within the same category; an unplanned item (0) with 1000 spent is hinted.
  - `suggestionsFor("Needs", ["groceries"])` leaves out Groceries; `suggestionsFor("Other", [])` equals `OTHER_SUGGESTIONS`; an unknown category gives `[]`.
- [ ] **Step 2:** Run `npx vitest run lib/budget/lastCycleHints.test.ts lib/budget/editPlan.test.ts`. Expected: the new cases FAIL.
- [ ] **Step 3:** Implement both functions, run again. Expected: PASS.
- [ ] **Step 4: Hook.** Read both cycles from IDB. Return null unless the carry marker is `carried` or `dismissed` and the `localStorage` flag `allocat-plan-reviewed:<year>-<month>` is unset. Done sets the flag. Guard storage with try/catch.
- [ ] **Step 5: Total step.** Show `TotalStep` when `totalBudget` is 0 and there are no items. "Set budget" is disabled at 0 and calls `onSaveTotal`; Cancel calls `onDone`. Show the previous total only when `useCarrySource` returns one.
- [ ] **Step 6: Chips.** Show them for a category that had no items when Edit opened. A tap adds a new row with the name filled and focuses its amount.
- [ ] **Step 7: Check in the preview:** a copied month shows "Copied from" and the two hints, gone after Done; Start from scratch goes total, tiles, chips; Cancel returns to the empty month; a future month works the same.
- [ ] **Step 8:** Commit: `feat(budget): new-month start in Edit mode`

### Task 6: Docs and final check

**Files:**
- Modify: `CLAUDE.md` (the Edit mode sentences under "Budget cycles")

- [ ] **Step 1:** Replace the Edit mode description with: tiles, the typed or follows-items rule, `editPlan.ts` as its single source, no server limits on over-budget amounts, delayed delete with Undo.
- [ ] **Step 2:** Run `npx vitest run`, `npx tsc --noEmit`, `npm run lint` together, then `npm run build`. Expected: no new failures.
- [ ] **Step 3: On an Android phone:** the focused field stays above the keyboard, the pinned line stays visible, swipe does not fight page scroll, back saves a pending delete.
- [ ] **Step 4:** Commit: `docs: describe the new budget Edit mode`
