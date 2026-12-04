"use client";

import { readMusicMuted } from "@/lib/wrapped/music-pref";
import { tickTimes } from "@/lib/wrapped/sfx-timing";

/**
 * Wrapped sound effects on the Web Audio API, mixed above the (quiet)
 * background music. Recorded effects are CC0 clips from Openverse/Freesound in
 * public/wrapped/sfx (provenance in CREDITS.txt); the count-up ticks and the
 * share "ding" are synthesized. Silent until `unlockSfx()` runs inside a user
 * gesture (browser autoplay rule) and whenever the shared Wrapped mute
 * (lib/wrapped/music-pref) is on.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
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

export const SAMPLES = [
  "page-turn", "glimmer", "cash-register", "typewriter-ding", "stamp",
  "notification", "coin-up", "tada", "fanfare", "level-up", "paper",
] as const;
export type Sample = (typeof SAMPLES)[number];
const buffers = new Map<Sample, Promise<AudioBuffer | null>>();

function load(c: AudioContext, name: Sample): Promise<AudioBuffer | null> {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(`/wrapped/sfx/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .catch(() => null);
    buffers.set(name, p);
  }
  return p;
}

/** Call from a tap/click. Safe to call often; the first call also preloads the clips. */
export function unlockSfx(): void {
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") void c.resume().catch(() => {});
  SAMPLES.forEach((n) => void load(c, n));
}

/**
 * Play a recorded clip `delay` seconds from now. If it is still loading it
 * plays when ready, unless that would be more than half a second late.
 * `maxDur` trims long clips with a short fade.
 */
export function playSample(name: Sample, delay = 0, gain = 1, maxDur?: number): void {
  const c = ready();
  if (!c) return;
  const due = c.currentTime + delay;
  void load(c, name).then((buf) => {
    if (!buf || !ready() || c.currentTime > due + 0.5) return;
    const at = Math.max(due, c.currentTime);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    src.connect(g).connect(master!);
    src.start(at);
    if (maxDur && maxDur < buf.duration) {
      g.gain.setValueAtTime(gain, at + maxDur - 0.25);
      g.gain.linearRampToValueAtTime(0.0001, at + maxDur);
      src.stop(at + maxDur + 0.02);
    }
  });
}

function ready(): AudioContext | null {
  const c = ctx;
  if (!c || !master || c.state !== "running" || readMusicMuted()) return null;
  return c;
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


const now = (c: AudioContext, delay = 0) => c.currentTime + delay;



/** Count-up ticks that slow down with the number. */
export function sfxCount(value: number, delay = 0.4, duration = 1.3) {
  const c = ready();
  if (!c) return;
  const times = tickTimes(duration, value);
  times.forEach((t, i) => tone(c, now(c, delay + t), 1500 + i * 40, 0.025, 0.12, "triangle"));
}




/** Share / save worked. */
export function sfxDing(delay = 0) {
  const c = ready();
  if (!c) return;
  tone(c, now(c, delay), 1046, 0.35, 0.25, "sine");
  tone(c, now(c, delay + 0.07), 1568, 0.4, 0.16, "sine");
}
