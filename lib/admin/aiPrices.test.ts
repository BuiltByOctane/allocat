import { describe, expect, it } from "vitest";
import { estimateCostUsd } from "./aiPrices";

const row = { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, audio_seconds: 0 };

describe("estimateCostUsd", () => {
  it("prices Opus 5.5 at $4 in and $20 out per million", () => {
    expect(estimateCostUsd({ ...row, model: "claude-opus-5-5", input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBe(24);
  });

  it("prices cache reads and writes", () => {
    expect(
      estimateCostUsd({ ...row, model: "claude-opus-5-5", cache_read_tokens: 1_000_000, cache_write_tokens: 1_000_000 }),
    ).toBeCloseTo(5.2);
  });

  it("is null for a model it doesn't know", () => {
    expect(estimateCostUsd({ ...row, model: "some-model", input_tokens: 10 })).toBeNull();
  });

  it("prices ElevenLabs audio by the minute (0 until a rate is set)", () => {
    expect(estimateCostUsd({ ...row, model: "elevenlabs-scribe", audio_seconds: 600 })).toBe(0);
  });
});
