"use client";

import { readMusicMuted } from "@/lib/wrapped/music-pref";
import { tickTimes } from "@/lib/wrapped/sfx-timing";

/**
 * Wrapped sound effects, synthesized with the Web Audio API — no files, no
 * licences, mixed above the (quiet) background music. Silent until `unlockSfx()`
 * runs inside a user gesture (browser autoplay rule) and whenever the shared
 * Wrapped mute (lib/wrapped/music-pref) is on.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
const MASTER = 0.8;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = MASTER;
    master.connect(ctx.destination);
  }
  return ctx;
}

/** Call from a tap/click. Safe to call often. */
export function unlockSfx(): void {
  const c = audio();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

function ready(): AudioContext | null {
  const c = ctx;
  if (!c || !master || c.state !== "running" || readMusicMuted()) return null;
  return c;
}

function whiteNoise(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = b;
  return b;
}

/** Simple enveloped oscillator. */
function tone(c: AudioContext, at: number, freq: number, dur: number, peak: number, type: OscillatorType = "sine", glideTo?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(master!);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Filtered noise burst with a sweeping band-pass. */
function swish(c: AudioContext, at: number, dur: number, from: number, to: number, peak: number, q = 0.9) {
  const src = c.createBufferSource();
  src.buffer = whiteNoise(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

const now = (c: AudioContext, delay = 0) => c.currentTime + delay;

/** Slide change: airy page whoosh. */
export function sfxWhoosh(delay = 0) {
  const c = ready();
  if (c) swish(c, now(c, delay), 0.32, 600, 3200, 0.5, 0.7);
}

/** Headline / sticker landing: soft bubble pop. */
export function sfxPop(delay = 0, pitch = 1) {
  const c = ready();
  if (c) tone(c, now(c, delay), 520 * pitch, 0.09, 0.35, "sine", 980 * pitch);
}

/** Count-up ticks that slow down with the number. */
export function sfxCount(value: number, delay = 0.4, duration = 1.3) {
  const c = ready();
  if (!c) return;
  const times = tickTimes(duration, value);
  times.forEach((t, i) => tone(c, now(c, delay + t), 1500 + i * 40, 0.025, 0.12, "triangle"));
  if (times.length) tone(c, now(c, delay + duration), 880, 0.18, 0.22, "sine", 1320); // settle "ding"
}

/** Letter sliding out of the envelope: dry paper rustle. */
export function sfxPaper(delay = 0) {
  const c = ready();
  if (!c) return;
  swish(c, now(c, delay), 0.55, 2500, 6000, 0.32, 0.6);
  swish(c, now(c, delay + 0.18), 0.45, 4200, 2200, 0.22, 0.8);
}

/** Stamp / postmark landing: low muffled thud. */
export function sfxThud(delay = 0) {
  const c = ready();
  if (!c) return;
  tone(c, now(c, delay), 150, 0.16, 0.55, "sine", 60);
  swish(c, now(c, delay), 0.06, 900, 400, 0.18, 1.2);
}

/** Card complete: bright three-note chime. */
export function sfxChime(delay = 0) {
  const c = ready();
  if (!c) return;
  [784, 988, 1318].forEach((f, i) => tone(c, now(c, delay + i * 0.09), f, 0.6, 0.2, "sine"));
}

/** Share / save worked. */
export function sfxDing(delay = 0) {
  const c = ready();
  if (!c) return;
  tone(c, now(c, delay), 1046, 0.35, 0.25, "sine");
  tone(c, now(c, delay + 0.07), 1568, 0.4, 0.16, "sine");
}
