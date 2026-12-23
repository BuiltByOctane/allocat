/**
 * Languages the Voice log user can pick. "auto" lets ElevenLabs Scribe detect
 * the language (it sometimes hears Malayalam as Hindi); any other code is sent
 * to Scribe as `languageCode` and named to Claude in the parse request.
 * Shared by the phone and the parse route, which ignores any other value.
 */
export type VoiceLanguageCode = "auto" | "en" | "hi" | "ta" | "te" | "kn" | "ml" | "bn" | "mr" | "gu" | "pa";

export interface VoiceLanguage {
  code: VoiceLanguageCode;
  name: string;
  /** The language's own name, shown under the English one. */
  native: string;
}

export const VOICE_LANGUAGES: VoiceLanguage[] = [
  { code: "auto", name: "Auto detect", native: "" },
  { code: "en", name: "English", native: "" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "ta", name: "Tamil", native: "தமிழ்" },
  { code: "te", name: "Telugu", native: "తెలుగు" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", native: "മലയാളം" },
  { code: "bn", name: "Bengali", native: "বাংলা" },
  { code: "mr", name: "Marathi", native: "मराठी" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ" },
];

const BY_CODE = new Map(VOICE_LANGUAGES.map((l) => [l.code as string, l]));

/** A known language code, or "auto" for anything else (stale storage, a bad request). */
export function toVoiceLanguage(value: unknown): VoiceLanguageCode {
  return typeof value === "string" && BY_CODE.has(value) ? (value as VoiceLanguageCode) : "auto";
}

export function voiceLanguageName(code: VoiceLanguageCode): string {
  return BY_CODE.get(code)?.name ?? "Auto detect";
}
