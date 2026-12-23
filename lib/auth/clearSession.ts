import { clearDB } from "@/lib/db/hydrate";
import { FCM_TOKEN_KEY } from "@/components/pwa/PushRegistration";
import { resetAnalytics } from "@/lib/analytics/client";

/**
 * localStorage keys holding per-account / personal state. Cleared on logout and
 * account deletion so the next account on the same device never inherits the
 * previous user's settings, onboarding flags or cached insights.
 *
 * Device-level keys are intentionally PRESERVED: `allocat-device-id` (SMS dedupe
 * identity), `allocat-accent` / next-themes theme (cosmetic - clearing them
 * would flash on next paint), and the PWA / native install flags.
 */
export const ACCOUNT_SCOPED_LS_KEYS = [
  "allocat-tour-state",
  "allocat-confirm-autoallocate",
  "allocat-notif-sound",
  "allocat-weekly-insights",
  "allocat-debt-reminders",
  "allocat-insight-cache",
  "allocat-feedback-asked-at",
  "allocat-firstrun-dismissed",
  "allocat-trial-welcome-seen",
  "push-prompt-sessions",
  "push-prompt-dismissed",
  "mobile-hint-dismissed",
  "allocat-quiz-draft",
  "allocat-last-seen-day",
  "allocat-supporter-checked-day",
  "allocat-fcm-registered",
  "allocat-ios-shortcut",
  // Keys of removed features, still cleared so stale per-account data does
  // not linger on the device.
  "allocat-cycle-card-dismissed",
  "allocat-whats-new-seen",
  "allocat-whats-new-inboxed",
  "allocat-whats-new-cache",
  "allocat-founding-banner-dismissed",
  "allocat-wrapped-2026",
  "allocat-wrapped-2026-dismissed",
  "allocat-wrapped-muted",
] as const;

/** Removes the account-scoped keys from the given storage. Pure - testable. */
export function clearAccountLocalStorage(storage: Pick<Storage, "removeItem">): void {
  for (const key of ACCOUNT_SCOPED_LS_KEYS) {
    storage.removeItem(key);
  }
}

/**
 * Wipes all client-side state tied to the signed-in account - the IndexedDB
 * cache and account-scoped localStorage. Call BEFORE navigating away on logout
 * or account deletion, then pair with a hard navigation (`window.location`) so
 * the in-memory React Query cache and provider state are dropped too. Best
 * effort: never throws.
 */
export async function clearClientSession(): Promise<void> {
  // Drop this device's FCM token FIRST, while the session cookie is still
  // valid - the server action authenticates the caller. Without this, a shared
  // device keeps receiving broadcasts addressed to the previous account until
  // someone signs in again and the token is reassigned.
  try {
    const token = window.localStorage.getItem(FCM_TOKEN_KEY);
    if (token) {
      const { unregisterFcmToken } = await import("@/lib/actions/push");
      await unregisterFcmToken(token);
      window.localStorage.removeItem(FCM_TOKEN_KEY);
    }
  } catch {
    /* best effort - never block sign-out on this */
  }

  // The next account on this device must not inherit this one's purchases.
  try {
    const { logoutBilling } = await import("@/lib/native/billing");
    await logoutBilling();
  } catch {
    /* best effort */
  }

  try {
    await clearDB();
  } catch {
    /* best effort - IDB may be unavailable */
  }
  try {
    if (typeof window !== "undefined") clearAccountLocalStorage(window.localStorage);
  } catch {
    /* best effort */
  }
  // Fresh anonymous id so the next account on this device is not linked to
  // this one in analytics.
  try {
    resetAnalytics();
  } catch {
    /* best effort */
  }
}
