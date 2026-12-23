/**
 * Runtime feature flags, stored in `app_config.flags` (jsonb) and served by
 * /api/app-config.
 *
 * These exist because every NEXT_PUBLIC_* switch is inlined at build time, so
 * turning one off means a redeploy - useless when the thing you need to switch
 * off is already live in a shipped Android build. Flags are kill switches, not
 * a config system: keep the list short and the semantics boolean-obvious.
 *
 * Defaults are "everything on", so a missing or corrupt row can never dark the app.
 * The one exception is billing_enabled: nothing is sold until it is switched on.
 */
export interface AppFlags {
  ai_enabled: boolean;
  sms_enabled: boolean;
  /** Daily AI message ceiling per account. */
  daily_ai_messages: number;
  /** PostHog product analytics + session replay (lib/analytics/client.ts). */
  analytics_enabled: boolean;
  /** Voice log in the AI tab (ElevenLabs speech to text + Claude). Kill switch - defaults on. */
  voice_enabled: boolean;
  /** Bill log in the AI tab (bill and statement upload read by Claude). Kill switch - defaults on. */
  bill_enabled: boolean;
  /** AI Planner chat (Claude with read tools and change cards). Kill switch - defaults on. */
  planner_enabled: boolean;
  /** Selling Premium and credit packs in the Android app. Off (default) shows "Request access" instead. */
  billing_enabled: boolean;
}

export const DEFAULT_FLAGS: AppFlags = {
  ai_enabled: true,
  sms_enabled: true,
  daily_ai_messages: 30,
  analytics_enabled: true,
  voice_enabled: true,
  bill_enabled: true,
  planner_enabled: true,
  billing_enabled: false,
};

export const FLAG_KEYS = Object.keys(DEFAULT_FLAGS) as Array<keyof AppFlags>;

/** Tolerant parse: unknown keys are dropped, wrong types fall back to default. */
export function parseFlags(raw: unknown): AppFlags {
  const out = { ...DEFAULT_FLAGS };
  if (!raw || typeof raw !== "object") return out;
  const obj = raw as Record<string, unknown>;

  for (const key of FLAG_KEYS) {
    const v = obj[key];
    if (typeof DEFAULT_FLAGS[key] === "boolean" && typeof v === "boolean") {
      (out[key] as boolean) = v;
    } else if (typeof DEFAULT_FLAGS[key] === "number" && typeof v === "number" && v > 0) {
      (out[key] as number) = Math.floor(v);
    }
  }
  return out;
}
