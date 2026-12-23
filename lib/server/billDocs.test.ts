import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { __resetBillDocsForTests, openBillDoc, takeBillDocRead } from "./billDocs";
import { openVoiceSession } from "./voiceSessions";

afterEach(() => {
  vi.useRealTimers();
  __resetBillDocsForTests();
});

describe("bill document tokens", () => {
  it("allows 8 reads of one document, then refuses", () => {
    const token = openBillDoc("u1");
    for (let i = 0; i < 8; i++) expect(takeBillDocRead(token, "u1")).toBe(true);
    expect(takeBillDocRead(token, "u1")).toBe(false);
  });

  it("refuses another user's token", () => {
    expect(takeBillDocRead(openBillDoc("u1"), "u2")).toBe(false);
  });

  it("refuses a token older than 15 minutes", () => {
    vi.useFakeTimers();
    const token = openBillDoc("u1");
    vi.advanceTimersByTime(15 * 60_000 + 1);
    expect(takeBillDocRead(token, "u1")).toBe(false);
  });

  it("refuses a tampered token", () => {
    const token = openBillDoc("u1");
    expect(takeBillDocRead(`${token}x`, "u1")).toBe(false);
  });

  it("refuses a Voice log session id", () => {
    expect(takeBillDocRead(openVoiceSession("u1"), "u1")).toBe(false);
  });
});
