import { describe, expect, it } from "vitest";
import { newThreadId, threadRows } from "./threads";

const row = (conversationId: string, createdAt: string) => ({ conversationId, createdAt });

describe("planner threads", () => {
  it("names Chat ids plainly and Budget planning ids with a plan prefix", () => {
    expect(newThreadId("chat")).not.toMatch(/^plan:/);
    expect(newThreadId("plan")).toMatch(/^plan:/);
  });

  it("picks the latest conversation of one thread and ignores the other", () => {
    const rows = [
      row("c1", "2026-12-20T10:00:00Z"),
      row("plan:p1", "2026-12-21T10:00:00Z"),
      row("c1", "2026-12-21T11:00:00Z"),
      row("plan:p1", "2026-12-21T12:00:00Z"),
    ];
    expect(threadRows(rows, "chat")).toEqual({ conversationId: "c1", rows: [rows[0], rows[2]] });
    expect(threadRows(rows, "plan")).toEqual({ conversationId: "plan:p1", rows: [rows[1], rows[3]] });
  });

  it("returns no rows and no id when the thread is empty", () => {
    expect(threadRows([row("c1", "2026-12-20T10:00:00Z")], "plan")).toEqual({ conversationId: null, rows: [] });
  });
});
