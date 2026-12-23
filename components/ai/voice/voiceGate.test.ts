import { describe, expect, it } from "vitest";
import { VOICE_MIN_BUILD, voiceGate } from "./voiceGate";

const base = { voiceEnabled: true, aiEnabled: true, isNative: false, build: null, hasPlan: true, loadFailed: false };

describe("voiceGate", () => {
  it("is off when voice or AI is switched off, before anything else", () => {
    expect(voiceGate({ ...base, voiceEnabled: false, hasPlan: false })).toBe("flag-off");
    expect(voiceGate({ ...base, aiEnabled: false })).toBe("flag-off");
  });

  it("asks an old Android build to update", () => {
    expect(VOICE_MIN_BUILD).toBe(16);
    expect(voiceGate({ ...base, isNative: true, build: 15 })).toBe("update-app");
    expect(voiceGate({ ...base, isNative: true, build: null })).toBe("update-app");
  });

  it("lets the voice build through", () => {
    expect(voiceGate({ ...base, isNative: true, build: 16 })).toBe("ok");
  });

  it("ignores the build number on the web", () => {
    expect(voiceGate({ ...base, isNative: false, build: 3 })).toBe("ok");
  });

  it("needs a plan for the current cycle", () => {
    expect(voiceGate({ ...base, hasPlan: false })).toBe("no-plan");
  });

  it("says the budget could not load instead of showing a dead orb", () => {
    expect(voiceGate({ ...base, loadFailed: true, hasPlan: false })).toBe("load-failed");
  });
});
