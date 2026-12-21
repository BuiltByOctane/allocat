/**
 * The address waiting for its signup code, handed from signup/login to
 * `/auth/verify`. Kept in sessionStorage, not the URL, so the email never
 * lands in analytics page URLs or browser history.
 */
const KEY = "allocat:verify-email";

export function setPendingVerifyEmail(email: string): void {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    /* storage blocked: the verify page falls back to signup */
  }
}

export function getPendingVerifyEmail(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearPendingVerifyEmail(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
