"use client";

import { useSyncExternalStore } from "react";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { festiveDay, isFestiveSeason, type FestiveDay } from "@/lib/festive/season";

/**
 * Seasonal decorations gate: runtime kill switch (`festive_enabled`) AND the
 * Dec 1 – Jan 6 window AND the user hasn't switched them off on this device.
 *
 * Everything date/storage-dependent goes through useSyncExternalStore with a
 * `false` server snapshot, so SSR and first paint render no decorations and
 * there is never a hydration mismatch — they fade in right after mount.
 */

const PREF_KEY = "allocat-festive-off";
const PREF_EVENT = "allocat-festive-pref";

function readOff(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribePref(cb: () => void): () => void {
  window.addEventListener(PREF_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PREF_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function setFestiveOff(off: boolean): void {
  try {
    if (off) localStorage.setItem(PREF_KEY, "1");
    else localStorage.removeItem(PREF_KEY);
  } catch {
    // storage blocked — the toggle just won't persist
  }
  window.dispatchEvent(new Event(PREF_EVENT));
}

// Date snapshot cached per page load (stable for useSyncExternalStore). A tab
// left open across midnight picks up the new day on the next reload — fine for
// a decoration.
let seasonCache: { inSeason: boolean; day: FestiveDay | null } | null = null;
function getSeason() {
  if (!seasonCache) {
    const now = new Date();
    seasonCache = { inSeason: isFestiveSeason(now), day: festiveDay(now) };
  }
  return seasonCache;
}
const subscribeNoop = () => () => {};
const SERVER_SEASON = { inSeason: false, day: null };

/** True while in season and not killed by the flag (ignores the user toggle). */
export function useFestiveSeason(): boolean {
  const flags = useAppFlags();
  const season = useSyncExternalStore(subscribeNoop, getSeason, () => SERVER_SEASON);
  return flags.festive_enabled && season.inSeason;
}

/** The user's own on/off for decorations on this device. */
export function useFestiveOff(): boolean {
  return useSyncExternalStore(subscribePref, readOff, () => false);
}

/** Whether to render decorations, and which big day (if any) it is today. */
export function useFestive(): { on: boolean; day: FestiveDay | null } {
  const inSeason = useFestiveSeason();
  const off = useFestiveOff();
  const season = useSyncExternalStore(subscribeNoop, getSeason, () => SERVER_SEASON);
  const on = inSeason && !off;
  return { on, day: on ? season.day : null };
}
