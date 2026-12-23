import { describe, expect, it } from "vitest";
import { lockState } from "./lockState";
import type { AiAccess } from "@/lib/ai/access";

function access(over: Partial<AiAccess> = {}, used: Partial<Record<"chat" | "voice" | "bill", number>> = {}): AiAccess {
  return {
    premium: false,
    trials: {
      chat: { used: used.chat ?? 0, limit: 5 },
      voice: { used: used.voice ?? 0, limit: 1 },
      bill: { used: used.bill ?? 0, limit: 1 },
    },
    ...over,
  };
}

describe("lockState", () => {
  it("shows nothing for Premium", () => {
    expect(lockState(access({ premium: true }), "chat")).toEqual({ locked: false, label: null, used: false });
  });

  it("counts free chat messages", () => {
    expect(lockState(access(), "chat").label).toBe("5 free messages");
    expect(lockState(access({}, { chat: 3 }), "chat").label).toBe("2 free messages");
    expect(lockState(access({}, { chat: 4 }), "chat").label).toBe("1 free message");
  });

  it("shows one free try for voice and bill", () => {
    expect(lockState(access(), "voice")).toEqual({ locked: false, label: "1 free try", used: false });
  });

  it("locks a used feature", () => {
    expect(lockState(access({}, { bill: 1 }), "bill")).toEqual({ locked: true, label: "Used · Upgrade", used: true });
    expect(lockState(access({}, { chat: 5 }), "chat").locked).toBe(true);
  });

  it("does not lock while access is loading", () => {
    expect(lockState(undefined, "voice")).toEqual({ locked: false, label: null, used: false });
  });
});
