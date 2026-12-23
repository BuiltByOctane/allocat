/**
 * Planner review sheet: which parts of a proposed change the user may edit
 * before Apply, and how the edited card is rebuilt. Only values change
 * (amounts, names, labels); ids and `before` snapshots stay as the server
 * validated them, and Apply re-checks the result against the phone's data.
 */
import type { Change, ChangeCard } from "@/lib/ai/planner/changes";

export type FieldKind = "amount" | "text";

/** An editable value inside one change; `path` walks into the change object. */
export interface Field {
  path: (string | number)[];
  label: string;
  kind: FieldKind;
  /** planned amounts may be 0 (an item listed with nothing planned yet). */
  allowZero?: boolean;
}

export function fieldsOf(c: Change): Field[] {
  switch (c.type) {
    case "set_budget_total":
      return [{ path: ["amount"], label: "Budget total", kind: "amount" }];
    case "set_category_total":
      return [{ path: ["amount"], label: `${c.display ?? "Category"} total`, kind: "amount" }];
    case "add_item":
      return [
        { path: ["name"], label: "Name", kind: "text" },
        { path: ["planned"], label: "Planned", kind: "amount", allowZero: true },
      ];
    case "update_item": {
      const out: Field[] = [];
      if (c.name !== undefined) out.push({ path: ["name"], label: "Name", kind: "text" });
      if (c.planned !== undefined) out.push({ path: ["planned"], label: "Planned", kind: "amount", allowZero: true });
      return out;
    }
    case "delete_item":
      return [];
    case "move_money":
      return [{ path: ["amount"], label: "Amount", kind: "amount" }];
    case "log_spend":
      return [
        { path: ["amount"], label: "Amount", kind: "amount" },
        { path: ["label"], label: "Note", kind: "text" },
      ];
    case "add_goal":
      return [
        { path: ["name"], label: "Name", kind: "text" },
        { path: ["target"], label: "Target", kind: "amount" },
      ];
    case "update_goal": {
      const out: Field[] = [];
      if (c.name !== undefined) out.push({ path: ["name"], label: "Name", kind: "text" });
      if (c.target !== undefined) out.push({ path: ["target"], label: "Target", kind: "amount" });
      return out;
    }
    case "plan_cycle": {
      const out: Field[] = [{ path: ["total"], label: "Budget total", kind: "amount" }];
      c.categories.forEach((cat, ci) => {
        out.push({ path: ["categories", ci, "total"], label: `${cat.name} total`, kind: "amount", allowZero: true });
        cat.items.forEach((item, ii) =>
          out.push({ path: ["categories", ci, "items", ii, "planned"], label: item.name, kind: "amount", allowZero: true }),
        );
      });
      return out;
    }
  }
}

export const fieldKey = (index: number, path: Field["path"]) => `${index}:${path.join(".")}`;

export function readField(c: Change, path: Field["path"]): unknown {
  let cur: unknown = c;
  for (const step of path) cur = (cur as Record<string | number, unknown> | undefined)?.[step];
  return cur;
}

function writeField(c: Change, path: Field["path"], value: unknown): Change {
  const copy = structuredClone(c);
  let cur = copy as unknown as Record<string | number, unknown>;
  for (const step of path.slice(0, -1)) cur = cur[step] as Record<string | number, unknown>;
  cur[path[path.length - 1]] = value;
  return copy;
}

export interface Draft {
  include: boolean[];
  /** Raw input text per field, keyed by fieldKey. */
  values: Record<string, string>;
}

export function initialDraft(card: ChangeCard, toInput: (n: number) => string): Draft {
  const values: Record<string, string> = {};
  card.changes.forEach((c, i) => {
    for (const f of fieldsOf(c)) {
      const v = readField(c, f.path);
      values[fieldKey(i, f.path)] = f.kind === "amount" ? toInput(Number(v) || 0) : String(v ?? "");
    }
  });
  return { include: card.changes.map(() => true), values };
}

export type BuildResult =
  | { ok: true; card: ChangeCard; edited: boolean; count: number }
  | { ok: false; errors: Record<string, string>; count: number };

const NAME_MAX = 60;

/** The card as edited, or the problems that stop Apply (keyed like `values`, or `"<index>"` for a whole change). */
export function buildCard(card: ChangeCard, draft: Draft, parse: (text: string) => number): BuildResult {
  const errors: Record<string, string> = {};
  const changes: Change[] = [];
  let edited = false;
  card.changes.forEach((orig, i) => {
    if (!draft.include[i]) {
      edited = true;
      return;
    }
    let c = orig;
    for (const f of fieldsOf(orig)) {
      const key = fieldKey(i, f.path);
      const raw = draft.values[key] ?? "";
      let value: string | number;
      if (f.kind === "text") {
        value = raw.trim();
        if (!value) errors[key] = `${f.label} can't be empty.`;
        else if (value.length > NAME_MAX) errors[key] = `${f.label} is too long.`;
      } else {
        value = parse(raw);
        if (!Number.isFinite(value) || value < 0 || (!f.allowZero && value === 0)) {
          errors[key] = f.allowZero ? "Enter 0 or more." : "Enter an amount above 0.";
        }
      }
      if (value !== readField(orig, f.path)) {
        edited = true;
        c = writeField(c, f.path, value);
      }
    }
    if (c.type === "plan_cycle") {
      const cats = c.categories.reduce((s, x) => s + x.total, 0);
      if (cats > c.total) errors[String(i)] = "Categories add up to more than the budget total.";
      c.categories.forEach((cat, ci) => {
        const planned = cat.items.reduce((s, x) => s + x.planned, 0);
        if (planned > cat.total) errors[fieldKey(i, ["categories", ci, "total"])] = `Items plan more than ${cat.name}'s total.`;
      });
    }
    changes.push(c);
  });
  const count = changes.length;
  if (Object.keys(errors).length) return { ok: false, errors, count };
  return { ok: true, card: edited ? { ...card, changes, edited: true } : card, edited, count };
}
