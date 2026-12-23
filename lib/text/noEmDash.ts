/**
 * AlloCat copy never uses the em dash (U+2014). `noEmDash` cleans text the app
 * did not write itself (AI replies, model output) before it is shown: a spaced
 * dash becomes a comma, a bare one a comma and space. Source files are kept
 * free of the character by lib/text/noEmDash.test.ts.
 */
const EM_DASH = /\s*\u2014\s*/g;

export function noEmDash(text: string): string {
  return text.replace(EM_DASH, ", ");
}
