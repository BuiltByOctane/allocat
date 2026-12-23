import { describe, expect, it } from "vitest";
import { applyEvent, initialPlannerState, planTokenFor } from "./plannerState";

let n = 0;
const ids = () => `id${++n}`;
const at = "2026-12-21T10:00:00.000Z";

describe("applyEvent", () => {
  it("streams text into one assistant row", () => {
    let s = initialPlannerState("c1", []);
    s = applyEvent(s, { type: "text", delta: "Food is " }, ids, at);
    s = applyEvent(s, { type: "text", delta: "at ₹8,240." }, ids, at);
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ role: "assistant", text: "Food is at ₹8,240.", conversationId: "c1" });
  });

  it("adds a card as its own ready row, and later text starts a new row", () => {
    let s = initialPlannerState("c1", []);
    s = applyEvent(s, { type: "text", delta: "Here you go." }, ids, at);
    s = applyEvent(s, { type: "card", card: { id: "k1", title: "Move", changes: [] } }, ids, at);
    s = applyEvent(s, { type: "text", delta: "Tap Apply." }, ids, at);
    expect(s.rows.map((r) => [r.text, r.card?.id ?? null, r.cardState])).toEqual([
      ["Here you go.", null, null],
      ["", "k1", { status: "ready" }],
      ["Tap Apply.", null, null],
    ]);
  });

  it("clears the status line once words arrive", () => {
    let s = initialPlannerState("c1", []);
    s = applyEvent(s, { type: "status", text: "Checking your budget…" }, ids, at);
    s = applyEvent(s, { type: "text", delta: "Food " }, ids, at);
    expect(s.status).toBeNull();
    s = applyEvent(s, { type: "status", text: "Looking at past months…" }, ids, at);
    s = applyEvent(s, { type: "text", delta: "is fine." }, ids, at);
    expect(s.status).toBeNull();
  });

  it("shows the status line until done", () => {
    let s = initialPlannerState("c1", []);
    s = applyEvent(s, { type: "status", text: "Checking your budget…" }, ids, at);
    expect(s.status).toBe("Checking your budget…");
    s = applyEvent(s, { type: "done" }, ids, at);
    expect(s.status).toBeNull();
    expect(s.streamingId).toBeNull();
  });

  it("records an error and clears the status", () => {
    let s = initialPlannerState("c1", []);
    s = applyEvent(s, { type: "status", text: "x" }, ids, at);
    s = applyEvent(s, { type: "error", code: "busy" }, ids, at);
    expect(s).toMatchObject({ status: null, error: "busy" });
  });
});

describe("planTokenFor", () => {
  const row = (card: boolean) => ({
    id: "r",
    conversationId: "c",
    role: "assistant" as const,
    text: "",
    card: card ? { id: "k", title: "t", changes: [] } : null,
    cardState: null,
    createdAt: "",
  });
  it("keeps sending the plan token until a card arrives", () => {
    expect(planTokenFor("tok", [row(false)])).toBe("tok");
    expect(planTokenFor("tok", [row(false), row(true)])).toBeUndefined();
    expect(planTokenFor(undefined, [])).toBeUndefined();
  });
});
