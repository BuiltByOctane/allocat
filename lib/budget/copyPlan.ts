/**
 * "Copy to this month" from a past cycle into a current cycle that already has
 * a plan (allocat-design budget-page.js copyToThisMonth): the total becomes the
 * source total, items matched by category + name take the source's planned
 * amount, missing items are added (creating their category when it is
 * missing), and anything only in the current cycle is left alone. An EMPTY
 * current cycle uses the carry machinery instead (it keeps durable identity).
 * Pure: names are matched trimmed and case-insensitively.
 */

export interface CopySourceCategory {
  name: string;
  items: Array<{ name: string; planned: number; emoji?: string | null }>;
}

export interface CopyTargetCategory {
  id: string;
  name: string;
  items: Array<{ id: string; name: string; planned: number }>;
}

export interface CopyAdd {
  /** Existing target category id, or null when `categoryName` must be created. */
  categoryId: string | null;
  categoryName: string;
  name: string;
  planned: number;
  emoji: string | null;
}

export interface CopyPlan {
  total: number;
  updates: Array<{ itemId: string; categoryId: string; planned: number }>;
  adds: CopyAdd[];
  /** Category names to create before their adds, in source order. */
  newCategories: string[];
}

const key = (name: string) => name.trim().toLowerCase();

export function planCopyInto(
  source: { total: number; categories: CopySourceCategory[] },
  target: { categories: CopyTargetCategory[] },
): CopyPlan {
  const updates: CopyPlan["updates"] = [];
  const adds: CopyAdd[] = [];
  const newCategories: string[] = [];
  const targetByName = new Map(target.categories.map((c) => [key(c.name), c]));

  for (const sourceCat of source.categories) {
    if (!key(sourceCat.name)) continue;
    const targetCat = targetByName.get(key(sourceCat.name)) ?? null;
    if (!targetCat && sourceCat.items.length > 0 && !newCategories.some((n) => key(n) === key(sourceCat.name))) {
      newCategories.push(sourceCat.name.trim());
    }
    const targetItems = new Map((targetCat?.items ?? []).map((i) => [key(i.name), i]));
    for (const item of sourceCat.items) {
      if (!key(item.name)) continue;
      const existing = targetItems.get(key(item.name));
      if (existing && targetCat) {
        if (existing.planned !== item.planned) {
          updates.push({ itemId: existing.id, categoryId: targetCat.id, planned: item.planned });
        }
        continue;
      }
      adds.push({
        categoryId: targetCat?.id ?? null,
        categoryName: targetCat?.name ?? sourceCat.name.trim(),
        name: item.name.trim(),
        planned: item.planned,
        emoji: item.emoji ?? null,
      });
    }
  }

  return { total: source.total, updates, adds, newCategories };
}
