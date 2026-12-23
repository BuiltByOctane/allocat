/**
 * The address waiting for its signup code, handed from signup/login to
 * `/auth/verify`. Kept in sessionStorage, not the URL, so the email never
 * lands in analytics page URLs or browser history.
 */
const KEY = "allocat:verify-email";

/**
 * The password typed at signup, saved to the account once the code is entered.
 * Memory only, never storage: after a reload the verify page asks for it again.
 */
let pendingPassword: string | null = null;

export function getPendingPassword(): string | null {
  return pendingPassword;
}

export function setPendingVerify(email: string, password: string): void {
  pendingPassword = password;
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

export function clearPendingVerify(): void {
  pendingPassword = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
