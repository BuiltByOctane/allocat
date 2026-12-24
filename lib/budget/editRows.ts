import { assignKeys, initialTyped, type KeyedRow, type TypedTotal } from "@/lib/budget/editPlan";

/**
 * What Budget Edit mode shows, kept steady while the data under it changes: a
 * sync swaps temporary ids for real ones, and a category that got its real id
 * loads again under a new query. Neither may drop focus, typed text or order.
 */

export interface EditSource<I> {
  id: string;
  name: string;
  allocated: number;
  loaded: boolean;
  items: I[];
}

export interface EditRow<C, I> {
  key: string;
  category: C;
  items: { key: string; item: I }[];
  /** The items have loaded at least once, so totals can be trusted. */
  ready: boolean;
  /** The total this category had as typed when it first loaded. */
  initial: TypedTotal;
  /** It had no items when it first loaded (it gets suggestions). */
  startedEmpty: boolean;
}

export interface EditView<C, I> {
  rows: EditRow<C, I>[];
  categoryKeys: Map<string, KeyedRow>;
  itemKeys: Map<string, KeyedRow>;
}

export function nextEditView<I extends { id: string; name: string; planned: number }, C extends EditSource<I>>(
  prev: EditView<C, I> | null,
  categories: readonly C[],
): EditView<C, I> {
  const categoryKeys = assignKeys(prev?.categoryKeys ?? new Map(), categories);
  const before = new Map(prev?.rows.map((row) => [row.key, row]));

  const loaded = categories.map((category) => {
    const key = categoryKeys.get(category.id)!.key;
    const old = before.get(key);
    // Reloading: keep what is on screen until the items are back.
    const items = category.loaded || !old ? category.items : old.items.map((row) => row.item);
    return { key, category, old, items };
  });

  // Named by category too, so two new "Gym" items in different categories stay apart.
  const itemKeys = assignKeys(
    prev?.itemKeys ?? new Map(),
    loaded.flatMap(({ key, items }) => items.map((item) => ({ id: item.id, name: `${key}/${item.name}` }))),
  );

  const rows = loaded.map(({ key, category, old, items }): EditRow<C, I> => {
    const place = new Map(old?.items.map((row, i) => [row.key, i]));
    const keyed = items.map((item) => ({ key: itemKeys.get(item.id)!.key, item }));
    keyed.sort((a, b) => (place.get(a.key) ?? Infinity) - (place.get(b.key) ?? Infinity) || 0);
    return {
      key,
      category,
      items: keyed,
      ready: category.loaded || !!old?.ready,
      initial: old?.ready
        ? old.initial
        : category.loaded
          ? initialTyped(category.allocated, items.reduce((sum, item) => sum + item.planned, 0))
          : null,
      startedEmpty: old?.ready ? old.startedEmpty : category.loaded && items.length === 0,
    };
  });
  return { rows, categoryKeys, itemKeys };
}
