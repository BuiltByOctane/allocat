import { describe, expect, it } from "vitest";
import { buildParseBody } from "./parseBody";

describe("buildParseBody", () => {
  it("sends the language the phrase was recorded in, not the current pick", () => {
    const body = buildParseBody(
      { transcript: "auto 50", sessionId: "s1", language: "ml" },
      { items: [], allocated: [], currency: "INR" },
    );
    expect(body).toEqual({ sessionId: "s1", transcript: "auto 50", items: [], allocated: [], currency: "INR", language: "ml" });
  });
});
