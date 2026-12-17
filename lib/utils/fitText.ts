/**
 * Font size (px) that keeps a one-line figure inside its box: `base` up to
 * `fitChars` characters, then scaled down in proportion to the length, never
 * below `min`. Pair with `white-space: nowrap; overflow: hidden` as a backstop.
 */
export function fitFontSize(text: string, base: number, min: number, fitChars: number): number {
  const len = [...text].length;
  if (len <= fitChars) return base;
  return Math.max(min, Math.floor((base * fitChars) / len));
}
