import { describe, expect, it } from "vitest";
import { maskText } from "./mask";

describe("maskText", () => {
  it("masks account numbers, keeping the last 4 digits", () => {
    const out = maskText("A/c No: 001234567890");
    expect(out).toContain("XXXX7890");
    expect(out).not.toContain("001234567890");
  });

  it("masks card numbers written in groups of four", () => {
    expect(maskText("Card 4111 1111 1111 1111 used")).toBe("Card XXXX1111 used");
    expect(maskText("Card 4111-1111-1111-1111 used")).toBe("Card XXXX1111 used");
  });

  it("keeps dates and amounts intact", () => {
    expect(maskText("12-12-2026 1234.00")).toBe("12-12-2026 1234.00");
    expect(maskText("Paid 1,23,456.78 on 01/12/2026")).toBe("Paid 1,23,456.78 on 01/12/2026");
  });

  it("masks long reference numbers inside UPI descriptions", () => {
    expect(maskText("UPI/412345678901/Swiggy")).toBe("UPI/XXXX8901/Swiggy");
  });

  it("masks emails and UPI handles", () => {
    expect(maskText("to ravi@okaxis now")).toBe("to [email] now");
    expect(maskText("me@mail.com")).toBe("[email]");
  });

  it("masks mobile numbers", () => {
    expect(maskText("call 9876543210")).toBe("call XXXX3210");
  });

  it("masks numbers that follow a dot or a comma", () => {
    expect(maskText("A/c No.001234567890")).toBe("A/c No.XXXX7890");
    expect(maskText("Ref.No.412345678901")).toBe("Ref.No.XXXX8901");
    expect(maskText("UPI,412345678901,Swiggy")).toBe("UPI,XXXX8901,Swiggy");
  });

  it("masks spaced mobile numbers", () => {
    expect(maskText("+91 98765 43210")).toBe("XXXX3210");
    expect(maskText("98765-43210")).toBe("XXXX3210");
  });

  it("still keeps decimal amounts and Indian grouping", () => {
    expect(maskText("123456789.00")).toBe("123456789.00");
    expect(maskText("12,34,56,789.00")).toBe("12,34,56,789.00");
  });
});
