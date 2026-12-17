import { describe, expect, it } from "vitest";
import { extractDeltas } from "./useChat";

const line = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}`;

describe("extractDeltas", () => {
  it("collects content deltas in order", () => {
    expect(extractDeltas([line("Hi"), line(" there"), ""].join("\n"))).toEqual(["Hi", " there"]);
  });

  it("stops at [DONE]", () => {
    expect(extractDeltas([line("a"), "data: [DONE]", line("b")].join("\n"))).toEqual(["a"]);
  });

  it("skips non-data, empty and malformed lines", () => {
    const chunk = [": ping", "event: x", "data: {not json", line(""), 'data: {"choices":[{"delta":{}}]}', line("ok")].join("\n");
    expect(extractDeltas(chunk)).toEqual(["ok"]);
  });
});
