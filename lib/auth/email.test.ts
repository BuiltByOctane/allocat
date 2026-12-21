import { describe, it, expect } from "vitest";
import { isValidEmail, normalizeCode, normalizeEmail } from "./email";

describe("email helpers", () => {
  it.each(["name@gmail.com", "a.b+tag@mail.co.in", "x@sub.example.org"])("accepts %s", (e) => {
    expect(isValidEmail(e)).toBe(true);
  });

  it.each(["", "name", "name@gmail", "name gmail.com", "name@ gmail.com", "@gmail.com", "a@b.c", "a@@b.com", "a@b..com"])(
    "rejects %p",
    (e) => {
      expect(isValidEmail(e)).toBe(false);
    },
  );

  it("normalizes case and whitespace", () => {
    expect(normalizeEmail("  Name@Gmail.COM ")).toBe("name@gmail.com");
  });

  it("keeps only digits of a pasted code", () => {
    expect(normalizeCode(" 123 456\n")).toBe("123456");
  });
});
