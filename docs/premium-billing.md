# Premium billing (Google Play through Adapty)

AI is Premium; everything else is free. Premium is a Google Play subscription
sold in the Android app (build 17+), bought through the Adapty SDK, verified by
our server against Adapty, and spent as credits.

## What is sold

| Play product | Type | India price | Notes |
|---|---|---|---|
| `allocat_premium` base plan `monthly` | Subscription | ₹199 / month | |
| `allocat_premium` base plan `yearly` | Subscription | ₹1,799 / year | |
| offer `intro-monthly` | New customer, single payment 1 month | ₹99 | |
| offer `intro-yearly` | New customer, single payment 1 year | ₹1,499 | |
| offer `founder-monthly` | Developer determined, 12 months, tag `founder` | ₹99 / month | |
| offer `founder-yearly` | Developer determined, 1 year, tag `founder` | ₹899 | |
| `credits_25` / `credits_50` / `credits_110` | Consumable | ₹49 / ₹99 / ₹199 | Subscribers only (app and server) |

Other countries use Play's converted prices. The old `premium_plan_2026`
subscription (June, ₹79) is unused.

Adapty: products Premium monthly / Premium yearly / Credits 25 / 50 / 110.
Custom paywalls and placements:

| Placement ID | Paywall | Offers attached |
|---|---|---|
| `premium` | Premium 2026 | intro-yearly, intro-monthly |
| `premium_founder` | Premium founder 2026 | founder-yearly, founder-monthly |
| `credits` | Credit packs | none |

The app opens `premium_founder` when the user has a `founding_members` row
(read with the service role; `/api/ai/access` returns `founder`), else `premium`.
`profiles.founding_member_since` is only a mirror and is never trusted: users can
update their own profile row, and migration `20261223000000_profiles_server_columns.sql`
stops client roles changing it, `is_supporter` and `supporter_since`. Adapty attaches an offer
only when Play says the account can use it.

## Credits

`lib/premium/plans.ts`: 150 included credits per month, at most 30 a day
(India day). Costs: voice 1, bill 2, chat message 3, budget planning 6, bank
statement 15. Credit months count from the first purchase day (or the admin
grant day), not from renewals, so a late renewal notice can never pay out twice.
Pack credits never expire, are used after the included ones and ignore the daily
limit. A failed AI request gives its credits back (`refund_ai_credits`).

## Flow

1. App: `lib/native/billing.ts` activates Adapty with the AlloCat user id
   (`identify` before every call, `logout` on sign-out), loads products from the
   placement and buys with `makePurchase`.
2. App then calls `POST /api/premium/sync`, which reads the Adapty profile
   (`lib/server/premiumSync.ts`, server-side API v2) and writes
   `premium_subscriptions` and `credit_packs` / `credit_accounts`.
3. Adapty webhook `POST /api/adapty/webhook` (renewals, cancellations, refunds,
   purchases made while the app was closed) does the same re-read.
   A subscription belongs to the first AlloCat account it is read for
   (`claim_subscription`, table `subscription_owners`): Adapty shares a purchase
   with every login used with the same Google account, and those logins must not
   become Premium. To move one to another account, change `user_id` in
   `subscription_owners`, then have both accounts sync. Keep Adapty's "Sharing
   paid access between user accounts" off "Transfer access to new user", which
   would take the purchase away from the buyer.
4. `requireAi()` (`lib/server/aiAccess.ts`) treats an unexpired subscription or
   an admin grant as Premium and spends credits through `take_ai_credits`.

## Go-live checklist

- [ ] Run migration `supabase/migrations/20261222000000_premium_billing.sql`
      BEFORE deploying the web build (Premium AI requests fail with 503 without it).
- [ ] Run migration `supabase/migrations/20261224000000_subscription_owners.sql`
      BEFORE its web build (purchases are not saved without it).
- [ ] Env (Vercel and `.env.local`): `ADAPTY_SECRET_KEY` (Adapty > App
      settings > General > API keys, secret key). `NEXT_PUBLIC_ADAPTY_PUBLIC_KEY`
      and `ADAPTY_WEBHOOK_SECRET` are already set locally; check Vercel has them.
- [ ] Play Console: enroll in the 15% service fee (Payments profile; needs your
      acceptance of Google's terms). Until then Google takes 30%.
- [ ] Play Console: finish the merchant (PA-CB) verification BillDesk emailed.
- [ ] Build and upload Android build 17 (`npx cap sync android`, then Android
      Studio). It switches MainActivity to `singleTop` (Play purchases are
      cancelled under `singleTask`) and moves the OAuth return to
      `AuthRedirectActivity`. Test Google sign-in on it.
- [ ] Add a license tester (Play Console > Setup > License testing) and buy each
      plan and pack on build 17 (test purchases are free).
- [ ] Turn on the `billing_enabled` flag in /admin/config.

Done in the consoles on 2026-12-22: Play products and offers (active),
real-time notifications (all one-time products included), Adapty products,
offers, paywalls, placements and webhook.
