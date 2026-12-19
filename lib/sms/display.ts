/**
 * Display helpers for the SMS "to sort" screen (v2 transactions.html): a
 * readable merchant name, its initials for the avatar, and the budget item a
 * learned merchant rule points at. Pure - no IDB, no React.
 */
import { matchMerchantRule, type MerchantRule } from "@/lib/sms/match";

function titleCase(text: string): string {
  return text.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/**
 * "UPI RAHUL K" → { name: "Rahul K", upi: true }; "AMAZON PAY" → { name: "Amazon Pay", upi: false }.
 * Mixed-case names are kept as written (only all-caps bank text is re-cased).
 */
export function describeMerchant(raw: string | null | undefined): { name: string; upi: boolean } {
  const text = (raw ?? "").trim();
  if (!text) return { name: "Unknown merchant", upi: false };
  const upi = text.match(/^UPI[\s/:-]+(.+)$/i);
  const body = upi ? upi[1].trim() : text;
  const name = body === body.toUpperCase() ? titleCase(body) : body;
  return { name, upi: !!upi };
}

/** Up to two initials from a display name ("Amazon Pay" → "AP"); "?" when none. */
export function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .map((part) => part.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return letters || "?";
}

/**
 * The item a remembered merchant rule allocates to, when that item is one the
 * user can pick right now (this cycle's picker); otherwise null. Transfers to
 * people (UPI) never get a guess.
 */
export function suggestedItemId(
  merchantNormalized: string | null | undefined,
  merchantRaw: string | null | undefined,
  rules: MerchantRule[] | null | undefined,
  pickableIds: ReadonlySet<string>,
): string | null {
  if (!merchantNormalized || !rules?.length) return null;
  if (describeMerchant(merchantRaw).upi) return null;
  const rule = matchMerchantRule(merchantNormalized, rules);
  const id = rule?.budget_item_id ?? null;
  return id && pickableIds.has(id) ? id : null;
}
