/**
 * Amount text fields that group digits as you type, in the user's currency
 * locale ("75,000", "75.000", "75 000"). One decimal separator is allowed.
 */

function separators(locale: string): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  return {
    group: parts.find((p) => p.type === "group")?.value ?? ",",
    decimal: parts.find((p) => p.type === "decimal")?.value ?? ".",
  };
}

/** Keep digits and the first decimal separator; regroup the whole part. */
export function formatAmountInput(text: string, locale: string): string {
  const { decimal } = separators(locale);
  let whole = "";
  let fraction: string | null = null;
  for (const ch of text) {
    if (ch >= "0" && ch <= "9") {
      if (fraction === null) whole += ch;
      else if (fraction.length < 2) fraction += ch;
    } else if (ch === decimal && fraction === null) {
      fraction = "";
    }
  }
  whole = whole.replace(/^0+(?=\d)/, "");
  if (!whole && fraction === null) return "";
  const grouped = whole ? groupDigits(whole, locale) : "0";
  return fraction === null ? grouped : `${grouped}${decimal}${fraction}`;
}

function groupDigits(digits: string, locale: string): string {
  // BigInt keeps very long inputs exact (Number rounds past 2^53).
  return new Intl.NumberFormat(locale).format(BigInt(digits));
}

/** Parse what formatAmountInput produced (or anything typed) to a number. */
export function parseAmountInput(text: string, locale: string): number {
  const { decimal } = separators(locale);
  let out = "";
  let seenDecimal = false;
  for (const ch of text) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ch === decimal && !seenDecimal) {
      out += ".";
      seenDecimal = true;
    }
  }
  const value = parseFloat(out);
  return Number.isFinite(value) ? value : 0;
}

/** Initial field text for a stored amount ("" for 0). */
export function amountToInput(value: number, locale: string): string {
  if (!value) return "";
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

/** Whole amounts only (no decimals), at most `maxDigits` digits, grouped like
 *  formatAmountInput. Any separator typed is ignored, so "75.000" in a
 *  "." -grouping locale keeps reading as 75000. */
export function formatWholeAmountInput(text: string, locale: string, maxDigits = 12): string {
  const digits = text.replace(/\D/g, "").replace(/^0+/, "").slice(0, maxDigits);
  return digits ? formatAmountInput(digits, locale) : "";
}
