import { toVoiceLanguage, type VoiceLanguageCode } from "@/lib/ai/voice/languages";

/** The Voice log language picked on this device (localStorage; never synced). */
const KEY = "allocat-voice-lang";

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
    /* storage blocked: the pick lasts for this visit only */
  }
}
