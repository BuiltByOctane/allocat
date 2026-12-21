/**
 * Bill log: identifiers are masked on the device before any statement or bill
 * text is sent for reading. Account, card, reference and phone numbers keep
 * only their last 4 digits; emails and UPI handles go entirely. Dates and
 * amounts must survive (they use separators these patterns never span).
 */
const EMAIL = /[\w.+-]+@[\w.-]+/g;
const CARD = /\b\d{4}(?:[ -]\d{4}){2,3}\b/g;
const LONG_NUMBER = /(?<![\d.,])\d{9,18}(?!\d)(?!\.\d)/g;

function lastFour(match: string): string {
  const digits = match.replace(/\D/g, "");
  return `XXXX${digits.slice(-4)}`;
}

export function maskText(text: string): string {
  return text.replace(EMAIL, "[email]").replace(CARD, lastFour).replace(LONG_NUMBER, lastFour);
}
