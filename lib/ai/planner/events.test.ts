import { describe, expect, it } from "vitest";
import { encodeEvent, parseEvents, type PlannerEvent } from "./events";

describe("planner events", () => {
  it("round-trips every event type", () => {
    const events: PlannerEvent[] = [
      { type: "status", text: "Checking your budget…" },
      { type: "text", delta: "Hi" },
      { type: "card", card: { id: "c1", title: "Move", changes: [] } },
      { type: "done" },
      { type: "error", code: "busy" },
    ];
    const { events: out, carry } = parseEvents(events.map(encodeEvent).join(""), "");
    expect(out).toEqual(events);
    expect(carry).toBe("");
  });

  it("keeps a half-received event for the next chunk", () => {
    const full = encodeEvent({ type: "text", delta: "Hello there" });
    const first = parseEvents(full.slice(0, 10), "");
    expect(first.events).toEqual([]);
    const second = parseEvents(full.slice(10), first.carry);
    expect(second.events).toEqual([{ type: "text", delta: "Hello there" }]);
  });

  it("skips malformed lines", () => {
    expect(parseEvents("data: {nope\n\n" + encodeEvent({ type: "done" }), "").events).toEqual([{ type: "done" }]);
  });
});
