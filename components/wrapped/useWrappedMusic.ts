"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readMusicMuted, writeMusicMuted } from "@/lib/wrapped/music-pref";

/** Looping background track for the story (see public/wrapped/music/LICENSE.txt). */
export const WRAPPED_MUSIC_SRC = "/wrapped/music/wrapped-2026.m4a";
const TARGET_VOLUME = 0.22; // a bed under the sound effects
const FADE_MS = 900;
const MUTE_EVENT = "allocat:wrapped-muted";

function subscribeMuted(cb: () => void) {
  window.addEventListener(MUTE_EVENT, cb);
  return () => window.removeEventListener(MUTE_EVENT, cb);
}

/**
 * Background music for /wrapped. Browsers (and the Android WebView) only allow
 * audio after a user gesture, so `start()` is called from the first tap. The
 * track fades in/out, pauses while the app is backgrounded, and stops on
 * unmount. If the file is missing or fails to load, `available` stays false
 * and the mute button is hidden — the story works silently.
 */
export function useWrappedMusic() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const fade = useRef<ReturnType<typeof setInterval> | null>(null);
  const started = useRef(false);
  const [available, setAvailable] = useState(false);
  // External-store read: the server snapshot (sound on) keeps hydration stable.
  const muted = useSyncExternalStore(subscribeMuted, readMusicMuted, () => false);

  const rampTo = useCallback((target: number, then?: () => void) => {
    const el = audio.current;
    if (!el) return;
    if (fade.current) clearInterval(fade.current);
    const step = (target - el.volume) / (FADE_MS / 50);
    fade.current = setInterval(() => {
      const v = el.volume + step;
      if ((step >= 0 && v >= target) || (step < 0 && v <= target) || step === 0) {
        el.volume = Math.max(0, Math.min(1, target));
        if (fade.current) clearInterval(fade.current);
        then?.();
      } else {
        el.volume = Math.max(0, Math.min(1, v));
      }
    }, 50);
  }, []);

  useEffect(() => {
    const el = new Audio(WRAPPED_MUSIC_SRC);
    el.loop = true;
    el.preload = "auto";
    el.volume = 0;
    const ok = () => setAvailable(true);
    const fail = () => setAvailable(false);
    el.addEventListener("canplaythrough", ok, { once: true });
    el.addEventListener("error", fail);
    audio.current = el;

    const onVisibility = () => {
      if (!started.current || readMusicMuted()) return;
      if (document.hidden) el.pause();
      else void el.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      el.removeEventListener("error", fail);
      if (fade.current) clearInterval(fade.current);
      el.pause();
      el.src = "";
      audio.current = null;
    };
  }, []);

  /** Call from a user gesture (first tap). Safe to call repeatedly. */
  const start = useCallback(() => {
    const el = audio.current;
    if (!el || started.current) return;
    started.current = true;
    if (readMusicMuted()) return;
    void el.play().then(() => rampTo(TARGET_VOLUME)).catch(() => {
      started.current = false; // blocked; the next tap tries again
    });
  }, [rampTo]);

  const toggleMute = useCallback(() => {
    const el = audio.current;
    const next = !muted;
    writeMusicMuted(next);
    window.dispatchEvent(new Event(MUTE_EVENT));
    if (!el) return;
    if (next) {
      rampTo(0, () => el.pause());
    } else {
      started.current = true;
      void el.play().then(() => rampTo(TARGET_VOLUME)).catch(() => {});
    }
  }, [muted, rampTo]);

  return { available, muted, start, toggleMute };
}
