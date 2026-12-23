/**
 * Bill log: identifiers are masked on the device before any statement or bill
 * text is sent for reading. Account, card, reference and phone numbers keep
 * only their last 4 digits; emails and UPI handles go entirely. Dates and
 * amounts must survive (they use separators these patterns never span).
 */
const EMAIL = /[\w.+-]+@[\w.-]+/g;
const CARD = /\b\d{4}(?:[ -]\d{4}){2,3}\b/g;
/** Spaced Indian mobiles: "+91 98765 43210", "98765-43210". */
const MOBILE = /(?:\+91[ -]?)?(?<!\d)\d{5}[ -]\d{5}(?!\d)/g;
/** A run of 9-18 digits, unless it continues a formatted figure ("1,23,456") or is a decimal amount. */
const LONG_NUMBER = /(?<!\d)(?<!\d[.,])\d{9,18}(?!\d)(?!\.\d)/g;

function lastFour(match: string): string {
  const digits = match.replace(/\D/g, "");
  return `XXXX${digits.slice(-4)}`;
}

export function maskText(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(CARD, lastFour)
    .replace(MOBILE, lastFour)
    .replace(LONG_NUMBER, lastFour);
}
