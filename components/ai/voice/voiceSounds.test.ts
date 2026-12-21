import { describe, expect, it } from "vitest";
import { cueForTransition, playVoiceCue, unlockVoiceSounds } from "./voiceSounds";

describe("cueForTransition", () => {
  it("chimes when the stream goes live and when it stops", () => {
    expect(cueForTransition("connecting", "listening")).toBe("start");
    expect(cueForTransition("listening", "stopped")).toBe("stop");
  });

  it("plays the error tone on any error", () => {
    expect(cueForTransition("connecting", "error")).toBe("error");
    expect(cueForTransition("listening", "error")).toBe("error");
  });

  it("stays quiet otherwise", () => {
    expect(cueForTransition("connecting", "stopped")).toBeNull();
    expect(cueForTransition("idle", "connecting")).toBeNull();
    expect(cueForTransition("stopped", "connecting")).toBeNull();
    expect(cueForTransition("error", "error")).toBeNull();
  });
});

describe("without Web Audio", () => {
  it("never throws", () => {
    expect(() => unlockVoiceSounds()).not.toThrow();
    expect(() => playVoiceCue("start")).not.toThrow();
  });
});
