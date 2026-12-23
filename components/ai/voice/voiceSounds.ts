import type { CaptureStatus } from "./captureController";

/**
 * Voice log cues: a rising chime that eases in on the tap that starts a
 * recording, a falling end note that eases out when listening stops (played
 * in the tap that stops it, or on the status change when the silence timer,
 * the time limit or the server ends it), a low tone on an error. Both chimes
 * play while the mic is not opening or closing where possible: on Android a
 * mic switching on or off can cut off a sound that is playing. Synthesized with Web Audio, so there are no sound files. Every
 * call is a no-op when Web Audio is missing or blocked: a cue must never stop
 * a recording.
 */
export type VoiceCue = "start" | "stop" | "error";

export function cueForTransition(prev: CaptureStatus, next: CaptureStatus): VoiceCue | null {
  if (prev === next) return null;
  if (next === "error") return "error";
  if (prev === "listening" && next === "stopped") return "stop";
  return null;
}

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
}

/** Create or resume the AudioContext. Call inside the orb tap: WebViews only allow audio after a gesture. */
export function unlockVoiceSounds(): void {
  try {
    const c = audioContext();
    if (c && c.state === "suspended") void c.resume().catch(() => {});
  } catch {
    /* no audio */
  }
}

/** One note: when it starts (s after the cue), its pitch, and its envelope. */
export interface CueNote {
  at: number;
  freq: number;
  /** Fade-in length, eased in (slow start, then up to full). */
  attack: number;
  /** Time at full level. */
  hold: number;
  /** Fade-out length, eased out (quick drop, then a long soft tail). */
  release: number;
  gain: number;
}

/**
 * Start ("send"): E5 then A5, overlapping. End ("leave"): G5, E5, C5, the
 * last one a little longer. Error: one low tone. Each note rises in about
 * 10 ms (eased in) and fades out (eased out) over the rest of its length.
 */
const note = (at: number, freq: number, length: number, gain: number): CueNote => ({
  at,
  freq,
  attack: 0.01,
  hold: 0,
  release: length - 0.01,
  gain,
});

export const CUES: Record<VoiceCue, { delay: number; notes: CueNote[] }> = {
  start: {
    delay: 0,
    notes: [note(0, 659.25, 0.09, 0.18), note(0.06, 880, 0.12, 0.14)],
  },
  // A short wait lets Android hand the audio back from the mic first, which
  // otherwise swallows the first part of the note.
  stop: {
    delay: 0.12,
    notes: [note(0, 783.99, 0.1, 0.14), note(0.08, 659.25, 0.1, 0.14), note(0.16, 523.25, 0.16, 0.14)],
  },
  error: {
    delay: 0,
    notes: [{ at: 0, freq: 220, attack: 0.015, hold: 0.06, release: 0.16, gain: 0.09 }],
  },
};

const CURVE_POINTS = 32;

/** Gain over the fade-in: ease-in (quadratic), from 0 to peak. */
export function easeInCurve(peak: number, n = CURVE_POINTS): Float32Array {
  return Float32Array.from({ length: n }, (_, i) => peak * (i / (n - 1)) ** 2);
}

/** Gain over the fade-out: ease-out (cubic), from peak down to 0. */
export function easeOutCurve(peak: number, n = CURVE_POINTS): Float32Array {
  return Float32Array.from({ length: n }, (_, i) => peak * (1 - i / (n - 1)) ** 3);
}

function playNote(c: AudioContext, t0: number, n: CueNote): void {
  const start = t0 + n.at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.value = n.freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.setValueCurveAtTime(easeInCurve(n.gain), start, n.attack);
  // Curves may not overlap, so the fade-out starts just after the fade-in ends.
  const releaseAt = start + n.attack + Math.max(n.hold, 0.002);
  gain.gain.setValueCurveAtTime(easeOutCurve(n.gain), releaseAt, n.release);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(releaseAt + n.release + 0.02);
}

function schedule(c: AudioContext, cue: VoiceCue): void {
  try {
    const { delay, notes } = CUES[cue];
    const t0 = c.currentTime + 0.01 + delay;
    for (const n of notes) playNote(c, t0, n);
  } catch {
    /* no audio */
  }
}

/** Dev builds only: what each cue found, readable from a WebView debugger as window.__voiceCues. */
function logCue(cue: VoiceCue, state: string): void {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return;
  const w = window as unknown as { __voiceCues?: { cue: string; state: string; at: number }[] };
  (w.__voiceCues ??= []).push({ cue, state, at: Date.now() });
}

export function playVoiceCue(cue: VoiceCue): void {
  try {
    const c = audioContext();
    logCue(cue, c?.state ?? "none");
    if (!c) return;
    if (c.state === "running") return schedule(c, cue);
    // Android can pause the context while the mic starts or stops. Wake it
    // and play then, instead of dropping the cue without a sound.
    void c
      .resume()
      .then(() => {
        if (c.state === "running") schedule(c, cue);
      })
      .catch(() => {});
  } catch {
    /* no audio */
  }
}
