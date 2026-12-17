import { describe, expect, it } from "vitest";
import { paceTone } from "./pace";

describe("paceTone", () => {
  it("is good when spend keeps pace with the cycle", () => {
    expect(paceTone(50, 100, 0.5)).toBe("good");
  });
  it("is fast when more than 10 points ahead", () => {
    expect(paceTone(61, 100, 0.5)).toBe("fast");
  });
  it("is over once spending passes the budget", () => {
    expect(paceTone(101, 100, 0.9)).toBe("over");
  });
  it("is good with no budget", () => {
    expect(paceTone(0, 0, 0.5)).toBe("good");
  });
  it("is not fast at exactly 10 points ahead", () => {
    expect(paceTone(60, 100, 0.5)).toBe("good");
  });
});
