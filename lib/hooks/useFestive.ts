"use client";

import { useSyncExternalStore } from "react";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { FESTIVE_PREF_KEY } from "@/lib/festive/constants";

/**
 * Festive decorations gate: runtime kill switch (`festive_enabled`, defaults
 * on) AND the user hasn't switched them off on this device. There is no date
 * window - the decorations show whenever this code is deployed; take them down
 * with the flag (instant) or by removing the code.
 *
 * Client-only state goes through useSyncExternalStore with a `false`/null
 * server snapshot, so SSR and first paint render no decorations and there is
 * never a hydration mismatch - they fade in right after mount.
 */

const PREF_KEY = FESTIVE_PREF_KEY;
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
    // storage blocked - the toggle just won't persist
  }
  window.dispatchEvent(new Event(PREF_EVENT));
}

const subscribeNoop = () => () => {};
const getMounted = () => true;
const getServerMounted = () => false;

/** True once mounted unless killed by the flag (ignores the user toggle). */
export function useFestiveEnabled(): boolean {
  const flags = useAppFlags();
  const mounted = useSyncExternalStore(subscribeNoop, getMounted, getServerMounted);
  return flags.festive_enabled && mounted;
}

/** The user's own on/off for decorations on this device. */
export function useFestiveOff(): boolean {
  return useSyncExternalStore(subscribePref, readOff, () => false);
}

/** Whether to render decorations. */
export function useFestive(): { on: boolean } {
  const enabled = useFestiveEnabled();
  const off = useFestiveOff();
  return { on: enabled && !off };
}
