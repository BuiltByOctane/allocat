/** Android versionCode of the first build with the microphone permission. */
export const VOICE_MIN_BUILD = 16;

export type VoiceGate = "ok" | "flag-off" | "update-app" | "load-failed" | "no-plan";

/**
 * Whether the orb can be shown. An old APK has no RECORD_AUDIO permission,
 * and a missing permission looks the same as a denied one to the page, so the
 * build number is the signal (null = unknown, treated as old).
 */
export function voiceGate(i: {
  voiceEnabled: boolean;
  aiEnabled: boolean;
  isNative: boolean;
  build: number | null;
  hasPlan: boolean;
  /** The budget items could not be read. */
  loadFailed?: boolean;
}): VoiceGate {
  if (!i.voiceEnabled || !i.aiEnabled) return "flag-off";
  if (i.isNative && (i.build === null || i.build < VOICE_MIN_BUILD)) return "update-app";
  if (i.loadFailed) return "load-failed";
  if (!i.hasPlan) return "no-plan";
  return "ok";
}
