/**
 * Email helpers for the auth screens.
 *
 * The format check only catches typos ("name@gmail", "name gmail.com"). It
 * cannot prove an address exists: that is what the signup code does. Supabase
 * ("Confirm email" on) emails a one-time code, and the account has no session
 * until the code is entered (see `verifySignupCode`).
 */

/** Trim and lowercase, so "  Name@Gmail.com " and "name@gmail.com" are one account. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

// local@domain.tld: no spaces, one "@", a dot in the domain, TLD of 2+ letters.
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i;

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

export const INVALID_EMAIL_MSG = "Please enter a valid email address.";

/** Digits only, so a pasted "123 456" still works. */
export function normalizeCode(raw: string): string {
  return raw.replace(/\D/g, "");
}
