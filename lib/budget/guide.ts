import { fixedCategory } from "@/lib/budget/fixedCategories";

/**
 * 50/30/20 guide for Edit mode (allocat-design budget-page.js): Needs 50%,
 * Wants 30% (Other counts here), Savings 20% of the budget. A group within 5%
 * of the budget of its guide amount is "close". Pure; amounts in the user's
 * currency, formatted by the caller.
 */

export const GUIDE_SPLIT = { Needs: 0.5, Wants: 0.3, Savings: 0.2 } as const;
export const GUIDE_TOLERANCE = 0.05;

export type GuideGroupName = keyof typeof GUIDE_SPLIT;
export const GUIDE_GROUPS = Object.keys(GUIDE_SPLIT) as GuideGroupName[];

export interface GuideGroup {
  yours: number;
  guide: number;
  /** yours − guide */
  diff: number;
  status: "close" | "over" | "under";
}

export interface GuideEntry {
  category: string;
  planned: number;
}

/** Which guide group a category counts toward; legacy names count nowhere. */
export function guideGroupOf(category: string): GuideGroupName | null {
  const fixed = fixedCategory(category);
  if (!fixed) return null;
  return fixed.name === "Other" ? "Wants" : fixed.name;
}

export function guideFor(entries: GuideEntry[], budget: number): Record<GuideGroupName, GuideGroup> {
  const total = Math.max(0, budget);
  const yours: Record<GuideGroupName, number> = { Needs: 0, Wants: 0, Savings: 0 };
  for (const entry of entries) {
    const group = guideGroupOf(entry.category);
    if (group) yours[group] += entry.planned;
  }
  const tolerance = total * GUIDE_TOLERANCE;
  const out = {} as Record<GuideGroupName, GuideGroup>;
  for (const name of GUIDE_GROUPS) {
    const guide = Math.round(total * GUIDE_SPLIT[name]);
    const diff = yours[name] - guide;
    out[name] = {
      yours: yours[name],
      guide,
      diff,
      status: Math.abs(diff) <= tolerance ? "close" : diff > 0 ? "over" : "under",
    };
  }
  return out;
}

export type GuideNote =
  | { kind: "close" }
  | { kind: "off"; group: GuideGroupName; amount: number; direction: "over" | "under"; praise: boolean };

/**
 * The one-line summary: close overall, or the group furthest off the guide.
 * Null when there is nothing to judge (no budget or no planned entries).
 */
export function guideNote(entries: GuideEntry[], budget: number): GuideNote | null {
  if (!(budget > 0) || entries.length === 0) return null;
  const groups = guideFor(entries, budget);
  const off = GUIDE_GROUPS.filter((name) => groups[name].status !== "close").sort(
    (a, b) => Math.abs(groups[b].diff) - Math.abs(groups[a].diff),
  );
  if (off.length === 0) return { kind: "close" };
  const group = off[0];
  const { diff } = groups[group];
  return {
    kind: "off",
    group,
    amount: Math.abs(diff),
    direction: diff > 0 ? "over" : "under",
    praise: group === "Savings" && diff > 0,
  };
}

/** Sentence for a note; `fmt` formats money in the user's currency. */
export function guideNoteText(note: GuideNote | null, fmt: (amount: number) => string): string {
  if (!note) return "";
  if (note.kind === "close") return "Close to the 50/30/20 guide.";
  if (note.praise) return `Savings is ${fmt(note.amount)} above the 50/30/20 guide, nice.`;
  return `${note.group} is ${fmt(note.amount)} ${note.direction} the 50/30/20 guide.`;
}
