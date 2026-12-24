# Budget Edit screen: category tiles

Date: 2026-12-24. Status: waiting for approval.
Mockups: https://claude.ai/artifact/UkcTnmGNDNsh3YAQvvJQmk (pages "Final design", "Edit screen" option 1, "New month").

## Intent

The Budget Edit screen is cluttered and the eye has no clear path. Replace it with one path: what is left to assign, the four categories, then the items of one category. The Budget screen itself (hero, chart, cards, item rows, empty-month choices) does not change.

## Decided with the user

- Option "Category tiles", also used for new months.
- If the category total was not typed, it is calculated from the items and kept up to date.
- If the category total was typed first and the items grow past it, the total grows to fit and a round badge at the total box shows how much was added.

## Approaches considered

- **Category tiles (picked):** same order as the Budget screen; all four totals visible.
- One list with every category open in place: gets long, does not match the Budget screen's cards.
- Step by step, one category per screen: slow for quick fixes, hides the other categories.

## Screen, top to bottom

1. **Top bar:** month (not tappable while editing) and Done.
2. **Hero:** "Left to assign", the figure, then "of ₹75,000 budget" with a pencil. Tapping the budget amount edits it in place. Below zero, the label becomes "Over budget by" and the figure is red.
3. **Slim line:** once the hero has scrolled off, a line pinned to the top shows "Left to assign" (or "Over budget by"), the figure and Done. The hero itself never collapses on focus, so fields do not move under the finger.
4. **Tiles:** four per row, each with icon, name and total. Selected tile has a ring in the category colour. Older budgets with more categories wrap to more rows. The category open on the Budget screen starts selected.
5. **List card:** category total, items, Add item. An item row is a quiet grey minus, name, amount. No icon tile, no pencil.
6. **Footer:** "₹5,000 not given to items yet." only when a typed total has room left. Nothing otherwise.

The bottom "Not assigned" bar, the segmented control, the separate budget and total boxes, and their captions are removed.

## Category total rules

`typed` is the total the user typed, or nothing. `sum` is the planned sum of the items, including new rows and unsaved typing.

| Case | Total shown and saved | Badge |
|---|---|---|
| Not typed | `sum`, follows items up and down | none |
| Typed, `sum` at or below it | `typed` | none |
| Typed, `sum` above it | `sum` | `+₹(sum - typed)` |

- Lowering items again brings the total back to `typed` and removes the badge.
- Clearing the total box, or typing 0, returns to "not typed".
- While the total box has focus it shows exactly what is typed and no badge. The rule applies when it loses focus.
- Left to assign and the tile always use the total from this table.
- Opening Edit: a saved total larger than the items' sum counts as typed. Equal or smaller counts as not typed. There is no saved flag, so a badge does not come back after Done.

## Over budget

Category totals may add up to more than the budget. That is shown (red "Over budget by"), never blocked. Today the server refuses such writes, as well as items above their category total, and the phone then rolls the edit back. Those three limits are removed on the server. Negative amounts are still refused.

## Removing an item

- Tapping the minus slides the row and shows a red Delete. Swiping left does the same; a far swipe deletes.
- After Delete the row disappears and a bar shows "Transport deleted" with Undo for 5 seconds. The delete is only saved when the bar goes away, or on a second delete, Done, or leaving the screen. If the app is killed within those seconds, the item is still there.
- An item with spends asks first: title "Delete Groceries?", text "₹5,240 is already logged here. It stays in Transactions but stops counting in this budget.", buttons Delete and Cancel. This is what already happens today, without a warning.
- A typed total stays as typed after a delete. A total that was not typed drops.

## New month

- **Copied plan** (current automatic copy, banner and Undo unchanged): the hero adds "Copied from December". An item shows "Spent ₹4,650 in December" when last cycle's spending differed from its plan by at least 10% of that plan and at least 0.5% of last cycle's budget. This replaces the ₹500 rule mentioned earlier, so it works in every currency. Nothing is shown when nothing was logged. Shown until the first Done for that budget on this device. Amounts are never changed automatically.
- **From scratch:** with a budget of 0 and no items, Edit first asks "Budget for January", with "December was ₹75,000" when there is an earlier plan, grey tiles, and "Set budget". Cancel leaves. Then the normal screen opens.
- **Suggestions:** a fixed category with no items shows "Tap to add" chips from the existing starter lists. Tapping one adds a row with that name and focuses its amount. Used names disappear from the chips; the rest stay until Done.

## Saving

Edits save as each field loses focus, as today. The category total is now saved at the same moment instead of only on Done, so closing the app halfway keeps items and total in step. All writes go through the existing hooks and sync queue; nothing new is stored on the server and there is no migration.

## Non-goals

Budget screen changes, onboarding screens, renaming items in Edit (stays on the item page), reordering items, dragging money between categories, a custom keyboard bar.

## Constraints

- Colours and type from the kit tokens, light and dark. Solar icons. No em dashes. Currency through `useFormatCurrency`.
- Works offline and with temporary ids turning into real ones while the screen is open.
- Tap targets 44px or more; badge and Undo announced to screen readers; motion off under reduced motion.
