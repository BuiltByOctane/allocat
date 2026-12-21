import type { CaptureStatus } from "./captureController";

/**
 * Voice log cues: a rising chime when the stream is live ("speak now"), a
 * falling one when it stops, a low tone on an error. Synthesized with Web
 * Audio, so there are no sound files. Every call is a no-op when Web Audio is
 * missing or blocked: a cue must never stop a recording.
 */
export type VoiceCue = "start" | "stop" | "error";

export function cueForTransition(prev: CaptureStatus, next: CaptureStatus): VoiceCue | null {
  if (prev === next) return null;
  if (next === "error") return "error";
  if (prev === "connecting" && next === "listening") return "start";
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

const NOTES: Record<VoiceCue, number[]> = {
  start: [660, 880],
  stop: [880, 660],
  error: [220],
};
const NOTE_S = 0.08;
const GAIN = 0.08;

export function playVoiceCue(cue: VoiceCue): void {
  try {
    const c = audioContext();
    if (!c || c.state !== "running") return;
    const t0 = c.currentTime + 0.01;
    NOTES[cue].forEach((freq, i) => {
      const start = t0 + i * NOTE_S;
      const len = cue === "error" ? NOTE_S * 2 : NOTE_S;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      // Quick attack and release so the tone does not click.
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(GAIN, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + len);
      osc.connect(gain).connect(c.destination);
      osc.start(start);
      osc.stop(start + len + 0.02);
    });
  } catch {
    /* no audio */
  }
}
