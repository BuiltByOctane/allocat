/**
 * "rupee", "dollar", "euro", "pound" — the everyday word for a currency, from
 * its catalog label ("Indian Rupee", "US Dollar", "Pound Sterling"). Falls
 * back to "unit" when the label is empty.
 */
export function currencyUnitWord(label: string): string {
  const words = label.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "unit";
  if (words[0] === "pound") return "pound";
  return words[words.length - 1];
}
