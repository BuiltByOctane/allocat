import { describe, expect, it } from "vitest";
import { CUES, cueForTransition, easeInCurve, easeOutCurve, playVoiceCue, unlockVoiceSounds } from "./voiceSounds";

describe("cueForTransition", () => {
  it("plays the end note when listening stops", () => {
    expect(cueForTransition("listening", "stopped")).toBe("stop");
  });

  it("the start chime is played by the tap, not the status change", () => {
    expect(cueForTransition("connecting", "listening")).toBeNull();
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

describe("cue shapes", () => {
  it("the start eases in: it begins silent and rises slowly at first", () => {
    const c = Array.from(easeInCurve(1, 5));
    expect(c[0]).toBe(0);
    expect(c[c.length - 1]).toBe(1);
    expect(c[1] - c[0]).toBeLessThan(c[4] - c[3]);
  });

  it("the end eases out: it drops quickly, then fades to silence", () => {
    const c = Array.from(easeOutCurve(1, 5));
    expect(c[0]).toBe(1);
    expect(c[c.length - 1]).toBe(0);
    expect(c[0] - c[1]).toBeGreaterThan(c[3] - c[4]);
  });

  it("the end note falls and closes on its longest, lowest note", () => {
    const notes = CUES.stop.notes;
    const last = notes[notes.length - 1];
    for (const n of notes.slice(0, -1)) {
      expect(n.freq).toBeGreaterThan(last.freq);
      expect(n.release).toBeLessThan(last.release);
    }
  });

  it("the start rises", () => {
    const [a, b] = CUES.start.notes;
    expect(b.freq).toBeGreaterThan(a.freq);
  });
});

