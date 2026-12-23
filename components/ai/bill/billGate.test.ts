import { describe, expect, it } from "vitest";
import { billGate } from "./billGate";

const ok = { billEnabled: true, aiEnabled: true, hasPlan: true };

describe("billGate", () => {
  it("is ok when everything is on", () => {
    expect(billGate(ok)).toBe("ok");
  });

  it("is flag-off when bill log or AI is off, ahead of everything else", () => {
    expect(billGate({ ...ok, billEnabled: false, hasPlan: false, loadFailed: true })).toBe("flag-off");
    expect(billGate({ ...ok, aiEnabled: false })).toBe("flag-off");
  });

  it("reports a failed budget load before a missing plan", () => {
    expect(billGate({ ...ok, hasPlan: false, loadFailed: true })).toBe("load-failed");
  });

  it("needs a plan", () => {
    expect(billGate({ ...ok, hasPlan: false })).toBe("no-plan");
  });
});
