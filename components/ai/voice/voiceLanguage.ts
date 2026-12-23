import { useSyncExternalStore } from "react";
import { toVoiceLanguage, type VoiceLanguageCode } from "@/lib/ai/voice/languages";

/** The Voice log language picked on this device (localStorage; never synced). */
const KEY = "allocat-voice-lang";
const EVENT = "allocat-voice-lang";

export function readVoiceLanguage(): VoiceLanguageCode {
  try {
    return typeof window === "undefined" ? "auto" : toVoiceLanguage(window.localStorage.getItem(KEY));
  } catch {
    return "auto";
  }
}

export function saveVoiceLanguage(code: VoiceLanguageCode): void {
  try {
    window.localStorage.setItem(KEY, code);
  } catch {
    /* storage blocked: the pick is lost on reload */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The saved language; "auto" on the server render so hydration matches. */
export function useVoiceLanguage(): VoiceLanguageCode {
  return useSyncExternalStore(subscribe, readVoiceLanguage, () => "auto");
}
