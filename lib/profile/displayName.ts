// Validation for the user's display name (`profiles.full_name`), shared by the
// profile sheet and the server action that saves it.

export const DISPLAY_NAME_MAX = 40;

export type DisplayNameResult = { ok: true; value: string } | { ok: false; error: string };

/** Trim and check a typed name: required, at most DISPLAY_NAME_MAX characters. */
export function validateDisplayName(raw: string): DisplayNameResult {
  const value = raw.trim();
  if (!value) return { ok: false, error: "Enter your name." };
  // Count characters, not UTF-16 units, so an emoji is one.
  if (Array.from(value).length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `Keep it to ${DISPLAY_NAME_MAX} characters.` };
  }
  return { ok: true, value };
}
