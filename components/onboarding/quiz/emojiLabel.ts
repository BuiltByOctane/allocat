/**
 * Splits a quiz label like "🏠 Rent" into its leading emoji and the text, so
 * the emoji can sit in its own decorative slot. A label whose first word holds
 * a letter or digit has no leading emoji and is returned whole.
 */
export function splitEmojiLabel(label: string): { emoji: string | null; text: string } {
  const trimmed = label.trim();
  const space = trimmed.indexOf(" ");
  if (space <= 0) return { emoji: null, text: trimmed };
  const head = trimmed.slice(0, space);
  if (/[\p{L}\p{N}]/u.test(head)) return { emoji: null, text: trimmed };
  return { emoji: head, text: trimmed.slice(space + 1).trim() };
}
