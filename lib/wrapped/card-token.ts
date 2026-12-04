import { isTokenLive } from "@/lib/wrapped/window";

/** 32 random bytes, base64url, no padding. */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Resolve a public share-card token. Malformed and expired tokens never reach
 * the database; an unknown token is just null (the route answers 404).
 */
export async function resolveCardToken<Row>(
  token: string,
  now: Date,
  lookup: (token: string) => Promise<Row | null>,
): Promise<Row | null> {
  if (!TOKEN_RE.test(token) || !isTokenLive(now)) return null;
  return lookup(token);
}

const DOLLAR = new Set(["USD", "AUD", "CAD", "SGD", "HKD", "NZD"]);

/**
 * 3D coin sticker that matches the user's currency (3dicons premium, CC0).
 * `front` = the face-on set (dashboard banner); default = angled (cards, slides).
 */
export function coinFor(currency: string, angle: "dynamic" | "front" = "dynamic"): string {
  const c = currency.toUpperCase();
  const name =
    c === "INR" ? "rupee"
    : DOLLAR.has(c) ? "dollar"
    : c === "EUR" ? "euro"
    : c === "GBP" ? "pound"
    : c === "CNY" || c === "JPY" ? "yuan"
    : "3d-coin";
  if (angle !== "front") return `/wrapped/3d/${name}.png`;
  // Rupee: the owner-supplied light-gold coin (public/wrapped/coins/).
  return name === "rupee" ? "/wrapped/coins/rupee.png" : `/wrapped/3d/front/${name}.png`;
}
