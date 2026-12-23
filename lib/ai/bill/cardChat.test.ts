import { describe, expect, it } from "vitest";
import { buildCard, setGroupAmount, type BillCard } from "./group";
import { resolveLines } from "./resolve";
import { cardFor, type CardSource } from "./cycleChoice";
import { billLine, candidates, dec, nov } from "./testFixtures";
import type { BillLine, BillParse } from "./lines";
import {
  applyChatActions,
  BILL_CHAT_LIMITS,
  BILL_CHAT_SCHEMA,
  buildChatContext,
  validateChatReply,
  type BillChatAction,
  type RowState,
} from "./cardChat";

function card(lines: BillLine[], docType: BillParse["docType"] = "statement"): BillCard {
  const parse: BillParse = { docType, merchant: "Test Bank", lines };
  return buildCard(parse, resolveLines(parse, [nov, dec], candidates, "2026-12-21", 1), new Map());
}

const fmt = (n: number) => `Rs ${n}`;

function setup(c: BillCard, states: Record<string, RowState> = {}) {
  const stateOf = (k: string) => states[k] ?? "idle";
  const { context, aliases } = buildChatContext(c, stateOf, []);
  return { context, aliases, isIdle: (k: string) => stateOf(k) === "idle" };
}

const statement = () =>
  card([
    billLine({ date: "2026-12-02", amount: 123, description: "Swiggy" }),
    billLine({ date: "2026-12-05", amount: 87, description: "Zepto" }),
    billLine({ date: "2026-12-09", amount: 50, candidateId: null, newItemName: "Cabs", category: "Wants", description: "Uber" }),
  ]);

describe("buildChatContext", () => {
  it("lists rows, payments of a group and the items of each row's budget under aliases", () => {
    const c = statement();
    const { context, aliases } = setup(c);
    expect(context.rows.map((r) => [r.id, r.title, r.item, r.newItem, r.budget, r.amount, r.payments.length])).toEqual([
      ["r1", "Groceries", "Groceries", false, "December 2026", 210, 2],
      ["r2", "Uber", "Cabs", true, "December 2026", 50, 0],
    ]);
    expect(context.rows[0].payments.map((p) => [p.id, p.description])).toEqual([
      ["r1p1", "Swiggy"],
      ["r1p2", "Zepto"],
    ]);
    expect(context.items.map((i) => [i.id, i.name, i.budget])).toEqual([
      ["i1", "Groceries", "December 2026"],
      ["i2", "SIP", "December 2026"],
    ]);
    expect(aliases.rows.r1).toBe(c.groups[0].key);
    expect(aliases.items.i2.id).toBe("dec-sip");
    expect(JSON.stringify(context)).not.toContain("dec-sip");
  });

  it("names the budget question of a past bill", () => {
    const src: CardSource = {
      parse: { docType: "bill", merchant: "Cafe", lines: [billLine({ date: "2026-11-15" })] },
      cycles: [nov, dec],
      candidates,
      fallback: "2026-11-15",
      startDay: 1,
      matches: new Map(),
      today: "2026-12-21",
    };
    const { context } = buildChatContext(cardFor(src), () => "idle", []);
    expect(context.budgetChoice).toEqual({ billDate: "2026-11-15", own: "November 2026", current: "December 2026", chosen: null });
  });
});

describe("validateChatReply", () => {
  const act = (a: Partial<Record<string, unknown>>) => ({ type: null, target: null, item: null, name: null, amount: null, budget: null, ...a });

  it("keeps actions that fit the card and drops the rest", () => {
    const { context } = setup(statement());
    const out = validateChatReply(
      {
        reply: "Done \u2014 moved it.",
        actions: [
          act({ type: "move", target: "r1p2", item: "i2" }),
          act({ type: "move", target: "r9", item: "i1" }),
          act({ type: "move", target: "r1", item: "i99" }),
          act({ type: "amount", target: "r2", amount: 40.456 }),
          act({ type: "amount", target: "r1", amount: 10 }),
          act({ type: "amount", target: "r2", amount: -1 }),
          act({ type: "new_item", target: "r2", name: "  taxi  rides " }),
          act({ type: "ungroup", target: "r1" }),
          act({ type: "ungroup", target: "r2" }),
          act({ type: "allocate", target: "r2" }),
          act({ type: "explode", target: "r1" }),
        ],
      },
      context,
    );
    expect(out.reply).not.toContain("\u2014");
    expect(out.actions).toEqual<BillChatAction[]>([
      { type: "move", target: "r1p2", item: "i2" },
      { type: "amount", target: "r2", amount: 40.46 },
      { type: "new_item", target: "r2", name: "Taxi Rides" },
      { type: "ungroup", target: "r1" },
      { type: "allocate", target: "r2" },
    ]);
  });

  it("never touches a row that is allocated or in flight", () => {
    const c = statement();
    const { context } = setup(c, { [c.groups[0].key]: "allocated" });
    const out = validateChatReply({ reply: "", actions: [act({ type: "move", target: "r1p1", item: "i2" }), act({ type: "ungroup", target: "r1" })] }, context);
    expect(out.actions).toEqual([]);
  });

  it("sends a budget choice alone, and nothing else while the budget is unanswered", () => {
    const src: CardSource = {
      parse: { docType: "bill", merchant: "Cafe", lines: [billLine({ date: "2026-11-15" })] },
      cycles: [nov, dec],
      candidates,
      fallback: "2026-11-15",
      startDay: 1,
      matches: new Map(),
      today: "2026-12-21",
    };
    const { context } = buildChatContext(cardFor(src), () => "idle", []);
    expect(
      validateChatReply({ reply: "ok", actions: [act({ type: "allocate", target: "r1" }), act({ type: "budget", budget: "current" })] }, context)
        .actions,
    ).toEqual([{ type: "budget", budget: "current" }]);
    expect(validateChatReply({ reply: "ok", actions: [act({ type: "allocate", target: "r1" })] }, context).actions).toEqual([]);
  });

  it("caps the reply and the number of actions", () => {
    const { context } = setup(statement());
    const many = Array.from({ length: 60 }, () => act({ type: "allocate", target: "r2" }));
    const out = validateChatReply({ reply: "x".repeat(2000), actions: many }, context);
    expect(out.reply.length).toBe(BILL_CHAT_LIMITS.replyChars);
    expect(out.actions).toHaveLength(BILL_CHAT_LIMITS.actions);
  });

  it("survives a malformed answer", () => {
    const { context } = setup(statement());
    expect(validateChatReply(null, context)).toEqual({ reply: "", actions: [] });
    expect(validateChatReply({ reply: 5, actions: "x" }, context)).toEqual({ reply: "", actions: [] });
  });
});

describe("applyChatActions", () => {
  it("ungroups a group to change one of its payments", () => {
    const c = statement();
    const { aliases, isIdle } = setup(c);
    const out = applyChatActions(
      c,
      [
        { type: "move", target: "r1p2", item: "i2" },
        { type: "amount", target: "r1p2", amount: 80 },
      ],
      aliases,
      isIdle,
      fmt,
    );
    const zepto = out.card.groups.find((g) => g.lines[0].description === "Zepto" && g.lines.length === 1)!;
    expect(zepto).toMatchObject({ itemId: "dec-sip", name: "SIP", editedAmount: 80, split: true });
    expect(out.card.groups.map((g) => g.lines.length)).toEqual([1, 1, 1]);
    expect(out.retargeted).toEqual([zepto.key]);
    expect(out.done).toEqual(["Zepto to SIP", "Zepto logged as Rs 80"]);
  });

  it("names a new item, ungroups a row and lists rows to allocate", () => {
    const c = statement();
    const { aliases, isIdle } = setup(c);
    const out = applyChatActions(
      c,
      [
        { type: "new_item", target: "r1", name: "Food Delivery" },
        { type: "ungroup", target: "r1" },
        { type: "allocate", target: "r2" },
      ],
      aliases,
      isIdle,
      fmt,
    );
    expect(out.card.groups.filter((g) => g.split).map((g) => [g.itemId, g.name])).toEqual([
      [null, "Food Delivery"],
      [null, "Food Delivery"],
    ]);
    expect(out.allocate).toEqual([c.groups[1].key]);
  });

  it("returns a budget choice without touching the card", () => {
    const c = statement();
    const { aliases, isIdle } = setup(c);
    const out = applyChatActions(c, [{ type: "budget", budget: "current" }], aliases, isIdle, fmt);
    expect(out).toMatchObject({ card: c, budget: "current" });
  });

  it("skips a row allocated since the answer was asked for", () => {
    const c = statement();
    const { aliases } = setup(c);
    const out = applyChatActions(c, [{ type: "amount", target: "r2", amount: 10 }], aliases, (k) => k !== c.groups[1].key, fmt);
    expect(out.card).toBe(c);
    expect(out.done).toEqual([]);
  });

  it("does not edit the amount of a payment that is a pending bank SMS", () => {
    const c0 = statement();
    const c = { ...c0, groups: c0.groups.map((g, i) => (i === 1 ? { ...g, pendingSms: { [g.lines[0].key]: "sms1" } } : g)) };
    const { aliases, isIdle } = setup(c);
    const out = applyChatActions(c, [{ type: "amount", target: "r2", amount: 10 }], aliases, isIdle, fmt);
    expect(out.card).toBe(c);
    expect(setGroupAmount(c, c.groups[1].key, 10)).toBe(c);
  });
});

describe("BILL_CHAT_SCHEMA", () => {
  // The API takes a nullable enum only as anyOf with {type: "null"}; a type
  // array beside enum made every request fail.
  it("never puts enum next to a type array", () => {
    const bad: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (!node || typeof node !== "object") return;
      const n = node as Record<string, unknown>;
      if (Array.isArray(n.type) && "enum" in n) bad.push(path);
      for (const [k, v] of Object.entries(n)) walk(v, `${path}.${k}`);
    };
    walk(BILL_CHAT_SCHEMA, "schema");
    expect(bad).toEqual([]);
  });
});

describe("bill items in the chat", () => {
  const meal = () =>
    card(
      [
        billLine({ description: "Chapati", quantity: 3, unitPrice: 20, amount: 63 }),
        billLine({ description: "Dal", quantity: 1, unitPrice: 150, amount: 157.5 }),
        billLine({ description: "Water", amount: 20, candidateId: null, newItemName: "Drinks", category: "Wants" }),
      ],
      "bill",
    );
  const act = (a: Record<string, unknown>) => ({ type: null, target: null, item: null, name: null, amount: null, quantity: null, budget: null, ...a });

  it("lists every item of a bill with its printed count and price, single rows too", () => {
    const { context } = setup(meal());
    expect(context.rows.map((r) => r.payments.map((p) => [p.id, p.description, p.quantity, p.unitPrice, p.amount]))).toEqual([
      [
        ["r1p1", "Chapati", 3, 20, 63],
        ["r1p2", "Dal", 1, 150, 157.5],
      ],
      [["r2p1", "Water", null, null, 20]],
    ]);
  });

  it("keeps a quantity change only for a bill item with a count or price", () => {
    const { context } = setup(meal());
    const out = validateChatReply(
      {
        reply: "Updated.",
        actions: [
          act({ type: "quantity", target: "r1p1", quantity: 2 }),
          act({ type: "quantity", target: "r2p1", quantity: 2 }),
          act({ type: "quantity", target: "r1p2", quantity: -1 }),
          act({ type: "quantity", target: "r1", quantity: 2 }),
        ],
      },
      context,
    );
    expect(out.actions).toEqual([{ type: "quantity", target: "r1p1", quantity: 2 }]);
    const st = setup(statement()).context;
    expect(validateChatReply({ reply: "", actions: [act({ type: "quantity", target: "r1p1", quantity: 1 })] }, st).actions).toEqual([]);
  });

  it("re-prices the item in its group without ungrouping it", () => {
    const c = meal();
    const { aliases, isIdle } = setup(c);
    const out = applyChatActions(c, [{ type: "quantity", target: "r1p1", quantity: 2 }], aliases, isIdle, fmt);
    expect(out.card.groups).toHaveLength(2);
    expect(out.card.groups[0]).toMatchObject({ key: c.groups[0].key, total: 199.5 });
    expect(out.done).toEqual(["Chapati: 3 to 2, now Rs 42"]);
  });

  it("can take an item off the bill", () => {
    const c = meal();
    const { aliases, isIdle } = setup(c);
    const out = applyChatActions(c, [{ type: "quantity", target: "r1p2", quantity: 0 }], aliases, isIdle, fmt);
    expect(out.card.groups[0].lines.map((l) => l.description)).toEqual(["Chapati"]);
    expect(out.done).toEqual(["Dal taken off"]);
  });
});
