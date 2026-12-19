# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AlloCat — minimalist personal-finance PWA, also shipped as a native Android app (Capacitor) for SMS-based transaction tracking. Next.js 16 (App Router) + React 19 + Supabase + Dexie (IndexedDB) + TanStack Query 5 + Tailwind v4. Currency is multi-currency via `lib/number-format.ts` + `lib/currency/catalog` (INR is the default for legacy callers); do **not** assume hardcoded `en-IN`.

`package.json` declares `name: "AlloCat-web"` despite the directory name.

## Commands

```bash
npm run dev         # next dev
npm run build       # next build && serwist build (service worker bundling)
npm run start       # next start
npm run lint        # eslint (flat config in eslint.config.mjs)
npm run test        # vitest run (one-shot)
npm run test:watch  # vitest (watch)

npx vitest run lib/sms/match.test.ts        # single file
npx vitest run -t "matches exact rule"      # single test by name
```

Test files live next to source (`*.test.ts`, e.g. `lib/ai/parseSmsTransaction.test.ts`, `lib/sms/match.test.ts`). No typecheck script — run `npx tsc --noEmit` if needed.

Use **pnpm** (per memory: `npm install` fails with ERESOLVE). Both `package-lock.json` and `pnpm-lock.yaml` are checked in.

### Android (Capacitor)

```bash
npx cap sync android                                  # copy web config + plugins into android/
CAP_SERVER_URL=http://192.168.1.20:3000 npx cap sync # point the shell at a LAN dev server
```

Requires Android Studio JBR (JDK 21). Open `android/` in Android Studio to build/run the APK.

## Required env (`.env.local`)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # push, AI daily counter, founding-member ledger, /admin
OPENROUTER_API_KEY=          # used by app/api/ai/chat
ADMIN_EMAILS=                # comma-separated allowlist for /admin; unset ⇒ 404
CRON_SECRET=                 # bearer token for /api/admin/cron/play-sync
PLAY_SA_JSON_B64=            # base64 service-account JSON for Play install stats
PLAY_BUCKET=                 # pubsite_prod_<id>
```

See `.env.example` for the full list (web push, FCM, PostHog).

## Architecture

### Offline-first sync (the central pattern — read this before touching data flow)

Every page reads from IndexedDB first; the network is a fallback and a background reconciler. Three layers cooperate:

1. **IDB cache** — `lib/db/AllocatDB.ts` defines a Dexie schema mirroring the Supabase tables (`profiles`, `budgets`, `categories`, `budget_items`, `goals`, `assets`, `asset_categories`, `asset_value_history`, `debts`, `reports`, `net_worth_snapshots`, `activity_logs`, `merchant_rules`, `sms_transactions`) plus three sync infra tables: `sync_queue`, `id_map`, `sync_meta`. Currently at schema version 20. The DB is a browser-only singleton via `getDB()` — calling it on the server throws. Schema version bumps live in `AllocatDB.ts` constructor; add a new `.version(N).stores({...})` block, never mutate prior versions.

2. **Hydration + prefetch** — on mount, `SyncProvider` (`lib/providers/SyncProvider.tsx`) calls `hydrateAllTables()` (`lib/db/hydrate.ts`), which pulls every table for the current user into IDB. Pulls are **deltas**: each table stores a `watermark` in `sync_meta` (the newest server `updated_at` it has seen) and asks only for `updated_at >= watermark`. Table behaviour is declared once in `TABLE_SPECS` — owner column, first-pull truncation, whether deletions can be reconciled — so adding a table means adding a spec, not another hand-written query. Rules that matter:
   - **Server timestamps only.** A client clock that runs fast would skip rows. `gte` (not `gt`) plus idempotent `bulkPut` makes a microsecond tie harmless.
   - **Deletions come from an id-only sweep.** A delta can never mention a row that no longer exists, so full-payload tables also fetch `select("id")` and feed the existing `selectRowsToDelete`. Truncated tables (`sms_transactions`, `activity_logs`, `asset_value_history`, `net_worth_snapshots`, `feedback`) are NOT swept — a missing id there just means "older than the cap".
   - **Truncation applies to the first pull only** (there is no watermark yet); later deltas need no cap.
   - **Degrades safely.** Without an `updated_at` column no watermark is ever stored, so a database that predates `20260912000000_delta_sync.sql` keeps doing exactly the full pulls it did before. Clearing a watermark is the recovery path for any reconcile bug.
   - One failing table no longer aborts the rest; its watermark stays put and the next reconcile re-asks for the same window.

   If `sync_meta.__userId__` differs from the active user, IDB is wiped first (multi-account device safety). If `sync_meta.__userId__` differs from the active user, IDB is wiped first (multi-account device safety). After hydration, `prefetchAllQueries()` (`lib/db/prefetch.ts`) warms the React Query cache from IDB so first navigation has no skeletons. Use `qc.fetchQuery` (not `prefetchQuery`) when adding new prefetched keys — staleTime semantics would otherwise serve stale entries across reloads.

3. **Mutation queue** — mutations write to IDB optimistically (with a `temp_<uuid>` id for INSERTs), then `useEnqueue()` appends a `SyncQueueItem` to `sync_queue`. `SyncEngine` (`lib/sync/SyncEngine.ts`) drains the queue: each `(table, operation)` pair maps to a server action via the `dispatch` table — when adding new tables/operations, you must register a dispatcher entry there or the item will permanently fail. Failure handling splits on whether the server actually answered (`isTransientSyncError`, `lib/sync/errors.ts`): a request that got **no verdict** — offline, DNS/TLS failure, 5xx, a timeout, fetch's `TypeError` — stays `pending` and retries **forever** with a capped backoff (`TRANSIENT_MAX_BACKOFF_MS`, 5 min), because dropping it would cost the user data. A real answer (validation, auth, not-found — including a per-item `error` from a bulk action) retries up to `MAX_RETRIES = 3` and then invokes `onRollback` (which invalidates relevant React Query keys). `applyFailure()` only classifies when its `cause` argument is passed, which is exactly the no-verdict case. `temp_` ids inside payloads are rewritten to real ids via `id_map` before the action fires — use `extractTempIds` patterns when designing new payloads.

   Three request-shaping rules live in the drain (a phone that was closed for a day comes back with a queue full of SMS, and one request per item was the old behaviour):
   - **Batched ops** — `bulkDispatch` maps a `(table, operation)` to a server action taking an ARRAY (today: `sms_transactions:INSERT` → `ingestSmsTransactionsBulk`). Up to `MAX_BATCH` independent items go in one round trip; the action returns one `BulkIngestOutcome` per input **positionally**, so a single bad item retries alone. `onSynced` fires ONCE per group. To make an op batchable, add a bulk action + a `bulkDispatch` entry — never change the per-item semantics.
   - **Superseded writes are dropped unsent** — `selectSupersededIds` deletes an older `UPDATE` when the immediately-following queued op writes the *same field signature* to the same record (five slider drags → one request). Only tables in `COLLAPSIBLE_UPDATE_TABLES`, never a delta-bearing op (PAYMENT/CATEGORIZE/ACHIEVE) and never `actual_amount` (it cascades into a linked asset/debt and logs activity). Adding a new `UPDATE` payload shape? Check it is an absolute write before the table goes on that list.
   - **One post-sync refresh per drain** — the engine emits `onDrainEnd` when the queue comes to rest; `SyncProvider` accumulates `forceRefreshTable` targets during a drain and flushes them once there (the 150 ms coalesce timer only applies to isolated mutations).

Cancellation: `clearDB()` bumps a module-level generation counter in `lib/db/hydrate.ts`, and every pull re-checks it before writing. A hydrate already in flight when the user signs out (or switches account) therefore discards its payload instead of resurrecting the previous user's rows. Single-table refreshes read the user id from `auth.getSession()` (local) — **not** `getUser()`, which is a network call to Supabase Auth on every invocation.

**Server-side auth is request-scoped.** `createClient()` and `getAuthedUser()` (`lib/supabase/server.ts`) are wrapped in React `cache()`, so one request verifies the user once no matter how deep the action chain goes (an SMS ingest reaches `quickLogSpend` → `addAssetEntry`/`makePayment` → notify). Use `getAuthedUser()` in new actions; a bare `supabase.auth.getUser()` reintroduces a network hop per call. `cache()` never spans requests, so two users can never share a result. Inside, it resolves through `getSessionUser()` (`lib/supabase/session.ts`), which prefers verifying the JWT locally against the cached JWKS (`auth.getClaims()`) and falls back to the `getUser()` round trip — the installed auth-js (2.68.0, pinned by supabase-js 2.49.1) has no `getClaims`, so today it is always the fallback; bumping supabase-js is what switches the saving on. `requireAdmin()` deliberately keeps its own `auth.getUser()` because it also needs `email_confirmed_at`. The middleware calls `getSessionUser()` directly (no React `cache()` in that runtime).

Cross-cutting rules:
- Server actions live in `lib/actions/<domain>.ts` and are the *only* path that talks to Supabase from the client side. They are also called directly during initial fetch (IDB miss) and via SyncEngine on flush.
- Read hooks live in `lib/hooks/use<Domain>.ts`. The pattern is: `getXFromIDB()` first; on miss, fall back to the server action. Each hook exports its query key constant (e.g. `DASHBOARD_KEY`, `budgetKey(month, year)`) — reuse these for invalidation.
- Mutation hooks must: (1) write to IDB optimistically, (2) `enqueue` the operation, (3) invalidate matching query keys in `onSuccess`.

### Budget cycles

A budget is a cycle, not necessarily a calendar month. `profiles.budget_start_day` (1–28, or 31 = "last day of the month", clamped to each month's length — `LAST_DAY` in `lib/budget/period.ts`, migration `20261217000000_budget_start_last_day.sql`, deploy it before the web build; per user; **nullable** = not chosen yet) sets the cycle's first day. The migration back-filled every existing profile to 1; profiles created after it start null, and the new user picks the day in onboarding or — if they skipped it — via `useStartDayGate` (`BudgetCycleSheet` first-time mode) before their first budget row is created; once stored it is never asked again. Null computes as 1 for all date maths (`clampStartDay`, trigger `coalesce`) but is never persisted as 1 on the user's behalf; read the stored choice with `startDayChoice` / `getStartDayChoiceIDB` / `useCurrentPeriod().startDayChosen`. Auto-carry is skipped while unchosen. `budgets.period_start/period_end` hold the range. The `budgets_stamp_period` BEFORE INSERT/UPDATE trigger (security invoker, per-user advisory lock) stamps the range from the owner's start day when the insert supplies none, and rejects overlap (`budget_period_overlap`). **Stored ranges win; the start day is only used to compute a range when none is stored.** `lib/budget/period.ts` is the single source of period math (IDB accessors `lib/budget/periodIDB.ts`, hooks `lib/hooks/useCurrentPeriod.ts`, server `lib/server/budget-period.ts`). To load the budget row behind a resolved period use `getBudgetForPeriodIDB` / `serverBudgetIdForPeriod` (id first, then same label only if its range contains the date). `useEnsureBudgetRow` refuses an overlapping label client-side (`BudgetPeriodOverlapError`) before any network call, because production masks server error messages. Never use `getMonth()+1` to pick a budget period; net-worth, the activity log and Transactions grouping stay calendar-based on purpose.

Categories are fixed: Needs, Wants, Savings, Other (`lib/budget/fixedCategories.ts` — name, Solar icon, tone; `categoryIcon` / `categoryTone` honour them on Budget, Home and Reports). A new plan is made on an empty cycle by copying the nearest earlier cycle (carry machinery, `useCarrySource` / `useCarryBudget`) or "Start from scratch" (the four categories via `useSetupBudget`, then Edit mode); onboarding makes the first plan itself (`lib/budget/starterPlan.ts`: the amount split 50/30/20, 60/20/20 or 40/30/30 with starter items, saved via `setupBudgetPlan`) unless the user skips; a past cycle can "Copy to this month" (`components/budget/useCopyPlan.ts`: carry into an empty current cycle, else a merge via item mutations, `lib/budget/copyPlan.ts`). There are no budget templates any more (the `budget_templates` table is unused); the `template_id` / `template_item_id` columns are the durable SMS identity carry keeps, not templates. Older budgets with other category names keep working; the Edit-mode 50/30/20 guide (`lib/budget/guide.ts`) shows only when every category is a fixed one.

Changing the start day is the direct server action `setBudgetStartDay` (not queued): it re-plans server-side (a null day plans from 1), guards against a stale preview, and applies via the RPC `apply_budget_cycle_switch` — a first-time choice is always written, even when it changes no budget (`rpcPlanFor`). The native SMS mirror stamps `"YYYY-MM"` for start-day-1 calendar months (old-APK compatibility) and `"start|end"` otherwise. Deploy order: migration `20261028000000_budget_cycle_start_day.sql` before the web build.

### Routing

- `app/admin/*` — internal admin portal (see below). Outside `(app)` on purpose.
- `app/(app)/*` — protected app shell. Five tabs (`lib/nav/navItems.ts`): Home `/dashboard`, Budget `/budget`, AlloCat AI `/chat` (raised centre tab), Wealth `/wealth` (segmented Net worth / Debt / Goals via `?tab=`), Profile `/profile`. `/net-worth`, `/debt`, `/goals` only `redirect("/wealth?tab=…")` (kept for old links, push payloads, shortcuts); detail pages live under `/wealth/{asset,debt,goal,lent}/…`. Activity, SMS, transactions, reports, notifications, support and what's new are Profile-owned sub-pages (`PROFILE_OWNED`). Home has no first-run checklist and there is no quick-action dock (logging is the Home quick-log card). Layout wraps in `SyncProvider`, with mobile-first 480px frame and `md:` desktop layout.
- `app/auth/*` — login / signup / oauth callback.
- `app/onboarding/page.tsx` — post-signup flow (`components/onboarding/OnboardingFlow.tsx`): welcome → monthly amount → payday (start day) → a live plan preview (Home's gauge card + the Needs/Wants/Savings split) → Android-only SMS permission step. "Skip for now" creates no budget.
- `app/share-target/` — PWA Web Share Target route (manifest `share_target` posts here); it redirects to `/dashboard?shared=…`, where the Home quick-log card (`components/dashboard/QuickLogCard.tsx`) parses it with `lib/ai/parseSpend.ts`.
- `app/api/ai/chat/route.ts` — streaming AI chat. Hard off-topic regex guard runs *before* the model call; topic detection in `lib/ai-utils.ts` decides which slice of `buildFinancialContext` to attach. AI is free for everyone; the only ceiling is `DAILY_AI_MESSAGES` (30/day/account) counted via the `increment_ai_usage` RPC, plus the per-instance burst limiter in `lib/server/rateLimit.ts`.
- `app/api/app-config/route.ts` — public force-update fields + runtime `flags`.
- `app/api/track/route.ts` — anonymous landing-site beacon (no IP/UA/cookie stored).
- `app/api/admin/*` — broadcast push + the Play install cron.

### Auth + middleware quirk

Auth uses `@supabase/ssr` with cookie-based sessions:
- `lib/supabase/server.ts` — server actions / RSCs
- `lib/supabase/client.ts` — browser
- `lib/supabase/middleware.ts` — `updateSession` refreshes tokens and gates routes

**Note**: The Next.js middleware file is named `proxy.ts` (not `middleware.ts`), exports a `proxy` function, and lives at the repo root. Do not rename it without verifying the Next 16 convention — both forms have existed across versions.

**Every matched request pays a Supabase Auth round trip**, so the matcher excludes `/api/*` and static assets, and `skipsAuth()` (`lib/supabase/middleware.ts`) additionally skips server-action POSTs (`Next-Action` header). Both authenticate themselves and — unlike an RSC render — can write the refreshed session cookie, so the middleware pass was pure duplication (a 40-item sync drain made 40 extra auth calls). Keep document/RSC navigations on the auth path: that is where the cookie rotation and the protected-route redirect happen.

Protected paths (redirect to `/auth/login` if no user) live in `PROTECTED_PREFIXES` (`lib/supabase/middleware.ts`): every top-level route under `app/(app)/`, plus `/onboarding` and `/admin`. Adding a new `(app)` route means adding it there — `lib/supabase/middleware.test.ts` fails otherwise.

### Monetization: free now, founding-member waitlist

AlloCat is **free for everyone** — no tiers, no trial, no caps, no paywall, no billing. A Premium tier is planned for later, decided from analytics; until then the only money surface is a **founding-member waitlist** (claim now, get "exclusive founding-member pricing" at launch). The old Adapty/Play-Billing subscription and the Ko-fi donation flow were both removed; any reference to entitlement, premium gating, trial, paywall or Ko-fi in app code is stale.

- `founding_members` table (user_id, email snapshot, source `app`|`kofi`, platform, claimed_at) — service-role only, zero RLS policies. This is the list honoured at Premium launch. Past Ko-fi donors were back-filled (`source='kofi'`); `supporters` / `profiles.is_supporter` are kept as historical data, unread by the app.
- `profiles.founding_member_since` mirrors membership so the offline-first app knows it from the hydrated profile. `useIsFoundingMember()` (`lib/hooks/useFoundingMember.ts`) — **cosmetic only** (the `CrownBadge`). Never gate a feature on it.
- `claimFoundingSpot()` (`lib/actions/founding.ts`) — called directly, **not** via the sync queue (a queued claim could land after the offer closed); enforces `founding_offer_open` server-side; idempotent.
- UI: `components/founding/FoundingBanner.tsx` (slim, dismissible dashboard row) + the offer section in `components/support/SupportPage.tsx` (Support page; the old "Why AlloCat is free" story was removed because a paid version ships from v2).
- Admin: two runtime flags in `/admin/config` (`founding_offer_open`, `founding_banner_visible`), the list at `/admin/support?tab=founding`, and a `founding` broadcast segment.

Migration: `supabase/migrations/20261005000000_founding_members.sql`.

### Admin portal (`/admin`)

Internal-only insights + operations. Plain RSC + server actions — **no React Query, no Dexie**; the offline-first stack is for the user app and must not leak in here.

- **Access**: `lib/admin/guard.ts` → `requireAdmin()`. Email allowlist from the server-only `ADMIN_EMAILS`; a non-admin gets `notFound()` (404, not 403 — `/admin` should not advertise itself). Call it at the top of **every** page, server action and route handler; a layout check does not protect an independently addressable server action. `/admin` is also in the protected-prefix list in `lib/supabase/middleware.ts`.
- **Reads**: `lib/admin/queries.ts` (`server-only`) via `createServiceClient()` — RLS is uniformly "own row", so cross-user reads have no other path. Aggregates are Postgres functions (`admin_overview`, `admin_daily_series`, `admin_user_search`, `admin_user_detail`, `admin_feature_usage`) in `supabase/migrations/20260908000000_admin_portal.sql`, all `security definer` with EXECUTE revoked from `public, anon, authenticated`. supabase-js has no GROUP BY / COUNT DISTINCT — that is why they exist.
- **Writes**: `lib/admin/actions.ts`. New tables (`landing_events`, `play_install_stats`, `push_campaigns`) have RLS on with **zero policies**, i.e. service-role only, matching `supporters` and `founding_members`.
- Pages: overview, growth (funnel + Play installs), users (+ detail, delete/force-signout/test-push), support (feedback inbox + founding members), broadcast, config.
- Charts are two inline-SVG components in `components/admin/charts/` — do not add a charting library.

**Active-user signal**: `activity_logs` records mutations only, so a user who opens the app daily just to read is invisible there. `touchLastSeen()` (`lib/actions/profile.ts`), called once per UTC day from `SyncProvider` and gated on a `localStorage` day key, writes two things: `profiles.last_seen_at` (for display on a user's detail page) and a row in **`user_active_days` (user_id, day)** — the actual DAU history. All DAU/WAU/MAU counts and the daily series read `user_active_days`; `last_seen_at` is a single overwritten column and **cannot** answer "how many were active on day X" (past buckets drain as users return). `activity_logs` distinct-users stays as the separate "engaged" number. Caveat: `SyncProvider` only mounts under `app/(app)/*`, so `/onboarding`, `/auth` and `/legal` do not count as activity.

**Platform (`profiles.last_app_mode`)**: written by that same daily `touchLastSeen()` call, from `Capacitor.isNativePlatform()`. It **must** be stamped client-side — the native shell is a Capacitor WebView of this same app, so `login()` and `/auth/callback` see an identical server request from both platforms and cannot distinguish them. Both previously hardcoded `'web'`, which made the column meaningless; that code and the old `updateAppMode()` action are gone. Do not reintroduce a server-side platform guess.

**Runtime flags** (`lib/config/flags.ts`, stored in `app_config.flags` jsonb): `ai_enabled`, `sms_enabled`, `daily_ai_messages`, `analytics_enabled`, `founding_offer_open`, `founding_banner_visible`. These exist because every `NEXT_PUBLIC_*` switch is inlined at build time and the thing needing a kill switch is usually an already-shipped Android build. Read server-side via `getServerFlags()` (60s memo, fails open) and client-side via `useAppFlags()`.

**Play install stats**: Play exposes no REST API for installs — the numbers come from the bulk-report CSVs in the developer account's GCS bucket. `lib/play/installs.ts` signs its own JWT (no `google-auth-library` dependency) and `lib/play/csv.ts` parses. **Those CSVs are UTF-16LE with a BOM**; decoding as UTF-8 silently breaks every column lookup. Nightly via `vercel.json` cron → `/api/admin/cron/play-sync` (CRON_SECRET bearer), plus a manual "Sync now" button.

**Push has two transports, and neither reaches everyone.** Web Push (VAPID, `lib/server/push-notify.ts`) reaches browsers and installed PWAs. The Capacitor Android shell has **no Web Push API at all**, so it registers an FCM token instead (`components/pwa/PushRegistration.tsx` → `fcm_tokens`) and is reached via `lib/server/fcm.ts` (HTTP v1, self-signed JWT → OAuth, no `google-auth-library`). `lib/server/push-broadcast.ts` fans out over both; counts are per **device**, not per person.

**Do not add FCM to `notifyUser`.** SMS spend alerts are already raised on-device by `lib/sms/ingestClient.ts` (`notifyLocal`) while the server path calls `notifyUser` for the same event — adding FCM there double-notifies every native user. Broadcasts have no on-device twin, which is why they can use both transports safely.

Native push needs `android/app/google-services.json` (committed; not a secret, it ships in the APK) plus `FCM_PROJECT_ID` / `FCM_SA_JSON_B64`. The channel id `allocat-broadcast-v2` must match in three places: the manifest `default_notification_channel_id` meta-data, `LocalNotifications.createChannel` in `PushRegistration.tsx`, and `android.notification.channel_id` in `fcm.ts`. Token pruning only fires on 404/UNREGISTERED — never on a bare 400, which is also what a malformed payload returns.

**Landing funnel**: `grow.allocat.xyz` (the separate `allocat-landing` repo) fires `navigator.sendBeacon` at `/api/track`. Anonymous by design — event name, coarse platform, path, referrer *hostname*. No IP, no user agent, no cookie, no id. Event names are allowlisted server-side.

### Product analytics (PostHog)

`lib/analytics/client.ts`, booted by `components/analytics/AnalyticsProvider.tsx` in the root layout. It is web-only on purpose: the Android shell is a WebView of the same app, and the `platform` super prop (`web`/`pwa`/`android`) splits them. No native SDK. Every export is a no-op without `NEXT_PUBLIC_POSTHOG_KEY`.

- **Anonymous**: never `identify()`, `person_profiles: "never"`, and `resetAnalytics()` runs on sign-out (`clearClientSession`) and on account switch (`hydrate.ts`).
- **Categorical props only**: `sanitizeProps` (`lib/analytics/sanitize.ts`) drops numbers and free text. Never pass amounts, merchant or category names, notes or SMS text. Autocapture and replay mask all text and inputs and block images.
- **Feature usage = sync writes**: `useEnqueue()` calls `trackWrite(table, operation)` → events like `budget_items_insert` or `debts_payment`. New mutations are tracked for free. `track()` is for the few non-write events (`AnalyticsEvent` union).
- Sent through the first-party `/ingest` rewrite (`next.config.ts`), which is excluded from the `proxy.ts` matcher and is NetworkOnly in `app/sw.ts`. `/admin` is never captured. Kill switch: the `analytics_enabled` runtime flag.
- The privacy policy "Analytics" section describes this contract. Update it whenever what is collected changes.

### Activity log

Server actions write to `activity_logs` via `lib/server/activity-logger.ts` (`logActivity` + `fmt` for INR formatting). Per memory: the SQL migration for the `activity_logs` table still needs to be run on Supabase if missing.

### What's new changelog

In-app changelog, not part of the sync engine. Table `public.whats_new_entries` (title, `body_md`, `tags` ⊆ `new|improved|fixed`, `image_url`, `published_at`, `notified_at`); RLS is authenticated select only, writes are service-role. Public storage bucket `whats-new` (png/jpeg/webp/gif, ≤ 2 MB). Migration `20261031000000_whats_new.sql` — run it before the web build.

- Reads: `getWhatsNewEntries` (`lib/actions/whatsNew.ts`) via `useWhatsNew` (`lib/hooks/useWhatsNew.ts`, React Query + `allocat-whats-new-cache` in localStorage). The query has its own `staleTime` (5 min) because the app default is `Infinity`; the localStorage copy is seeded into the query cache after mount with `updatedAt: 0` (never read during render — SSR/hydration safe), so it renders offline yet still refetches on every cold start. "Unseen" is per device (`allocat-whats-new-seen`, keyed on the latest `published_at`, so editing an entry never re-triggers "new").
- Surfaces: `/whats-new` page (in `PROTECTED_PREFIXES`), Profile row with a dot, dashboard `WhatsNewCard`.
- Inbox: `lib/whats-new/inbox.ts` copies notified entries ≤ 14 days old into the local Notifications inbox as id `whats-new:<entryId>`, kind `whats-new`. Seeded ids are tracked in `allocat-whats-new-inboxed` so a deleted inbox row stays deleted; `clearClientSession` clears that key (via `clearInboxed()`) because sign-out wipes the IDB inbox. Native FCM taps with url `/whats-new?e=<id>` map to the same id in `PushRegistration.tsx`.
- Admin: `/admin/whats-new` (create/edit/delete, markdown preview, image upload via `app/api/admin/whats-new/upload/route.ts`, "Notify everyone" → `broadcast("all", …)` with a two-step confirm and an already-notified warning). Only the admin sends a push.
- Publishing: `node scripts/whats-new.mjs add --title "<t>" [--tags new,improved] (--body "<md>" | --body-file <path>)`, `… list` (service role from `.env.local`; never sends a push).

**Rule:** once a user-facing feature is deployed and live in production (not merely merged — `published_at` is stamped `now()`, so an early entry announces something users cannot use yet), add a What's new entry: a short title and 1–3 plain-language markdown lines about what the user can now do, tagged `new`/`improved`/`fixed`, via `node scripts/whats-new.mjs add`. Skip refactors, internal/admin-only changes and invisible fixes. Never send a push — the admin does that from `/admin/whats-new`.

### AlloCat Wrapped 2026

Year-end recap at `/wrapped` (in `PROTECTED_PREFIXES`): graph-paper story slides, ending in a shareable 1080×1920 poster in the dashboard banner's style (dark-green texture, persona on a lime bar, rupee coins, frosted stat tiles). Not part of the sync engine — read-only, server-computed. Spec: `docs/superpowers/specs/2026-12-04-allocat-wrapped-design.md`.

- **Data**: `wrapped_2026_stats()` (security invoker — only ever the caller's rows) aggregates 2026; `getWrapped()` (`lib/actions/wrapped.ts`) caches it in `wrapped_2026` (stats jsonb, persona id, `share_token`), recomputing at most once per UTC day until Dec 31, then frozen. IDB can't do this: SMS/activity/snapshot first pulls are truncated. Migration `20261204000000_wrapped_2026.sql` — **apply before deploying**.
- **Rules live in pure, tested modules** under `lib/wrapped/`: `format.ts` (parse + `≈` time, signed %), `persona.ts` (rule-based persona; `personaCopy` renders a stored id), `slides.ts` (which slides / card blocks show — never a 0, a loss or an amount on the card), `window.ts` (dates).
- **Gating**: entry points (large `WrappedBanner` at the bottom of the dashboard — pure-CSS gradient, Wrapped type — and a Profile row) need the `wrapped_open` flag (defaults **off**) AND Dec 4 2026 – Jan 15 2027. `/wrapped` needs only the flag. Admins (`ADMIN_EMAILS`) bypass the flag to QA on prod.
- **Share card**: `app/api/wrapped/card/[token]` (public, token = 32 random bytes, dead after 2027-01-31). Layout is `components/wrapped/CardArt.tsx`, shared by `next/og` (PNG) and the in-app reveal — keep it to Satori-safe CSS (inline styles, flex, solid/dashed borders). The background texture is pre-baked to `public/wrapped/layers/back.jpg` by `scripts/wrapped/bake-layers.mjs`; fonts are static TTFs beside the route; `next.config.ts` `outputFileTracingIncludes` ships both to the function.
- **Sizing**: slides (390×720), the dashboard banner (400×200) and the in-app poster (360×640) are laid out on fixed design canvases scaled to fit (`components/wrapped/FitCanvas.tsx`) — never size Wrapped text to the viewport. Android WebViews scale fonts by the system "Font size" setting without scaling boxes; Wrapped measures that (`lib/wrapped/text-zoom.ts`) and cancels it, so every Wrapped font size must be written as `calc(Npx * var(--tz, 1))` (`fz()` inline). Text zoom is deliberately NOT locked app-wide natively (accessibility elsewhere).
- **Android** can't download/share files from the WebView (no plugin), so the native "Save image" opens the PNG URL in the browser via `@capacitor/browser`.
- **Preview** with sample data in dev: `/dev/wrapped?v=full|manual|fresh`, banner at `?v=banner` (404 outside `next dev`).
- 3D stickers: 3dicons.co premium (CC0) in `public/wrapped/3d/`.

### Native Android + SMS transaction tracking (Android-only)

The native app runs in **remote-URL WebView mode** (`capacitor.config.ts`): the shell loads the deployed Next.js app over the network, so SSR, server actions and the offline-first IDB layer work unchanged — no web assets are bundled (`webDir: "public"` is a CLI formality). `components/pwa/NativeShell.tsx` calls `SplashScreen.hide()` once mounted (auto-hide is disabled so users don't see a blank WebView during load).

The core native feature reads incoming bank/UPI **transaction** SMS and auto-categorizes spends. Full design in `docs/sms-feature.md`. Pipeline:

1. **Native receiver** (`android/app/src/main/java/app/allocat/mobile/`) — `SmsTransactionReceiver` fires even when the app is killed. `SmsFilter` applies an on-device financial-only gate (Play SMS-policy compliance). Messages are queued in `SmsQueue` (SharedPreferences); if the WebView is foregrounded, a `smsReceived` event is emitted. When app is closed, `SmsParser` (a Java port of the TS parser) + `SmsNotifier` post a transaction notification directly. **Only `RECEIVE_SMS` is declared — the app never reads the existing inbox (`READ_SMS` is intentionally absent).**
2. **JS bridge** — `components/pwa/SmsBridge.tsx` (native-only) listens for live events and drains the queue silently on open (native already notified). It mirrors merchant rules / quick-allocate targets / notif config into native via the `SmsReader` Capacitor plugin (`lib/native/SmsReader.ts`).
3. **Ingest** — `lib/sms/ingestClient.ts` parses on-device (`lib/ai/parseSmsTransaction.ts`, regex, **no LLM/network** — removed for Play compliance), matches a learned `merchant_rules` row (`lib/sms/match.ts`, exact > contains > regex), writes an optimistic `sms_transactions` IDB row, and enqueues a sync INSERT. **Privacy: only extracted fields + a hashed dedupe key sync to the server; the raw SMS body/sender stay on-device.** Only debits are tracked; credits are ignored.

**iPhone capture (PWA, no native app)**: a Shortcuts "Message" automation POSTs the bank SMS text to `app/api/shortcut/sms/route.ts`, authenticated by a per-user key (`shortcut_keys`, hash only). Parsed server-side in memory, never stored; lands as a pending row that `ShortcutReconciler` auto-allocates on next open via `reapplyRulesToPending`. Setup card `components/sms/ShortcutSetup.tsx`, public guide `/guides/iphone-sms`. Details in `docs/sms-feature.md`.

Keep `SmsParser.java` regex in sync with `lib/ai/parseSmsTransaction.ts` (both are documented as needing to match). Notifications go through `lib/native/notify.ts` (`notifyLocal`, no-op on web); sounds in `android/app/src/main/res/raw/` mapped by `lib/native/notifSounds.ts`.

### PWA

**Serwist** (`@serwist/next`), not next-pwa. The service worker source is `app/sw.ts`, configured via `serwist.config.js`; `npm run build` runs `serwist build` after `next build`. Disabled in dev. Manifest at `app/manifest.ts` (includes `share_target` and shortcuts). Install prompt UI in `components/ui/InstallPrompt.tsx`.

## Git commit messages

Keep commit messages short and precise. No detailed explanations/bodies needed for routine commits — a single concise subject line is enough.

## Path alias

`@/*` → repo root (see `tsconfig.json`). Use it for all internal imports.

## Design system

v2 iOS-style kit. Design source of truth: `../allocat-design` (static HTML mockups + page CSS; rules in `../allocat-design/KIT.md` — read it before UI work).

- **CSS kit** in `app/kit/`: `tokens.css` (colours, glass, type, radii, motion), `ui.css` (shared components: `.card`, `.list > li > .row`, `.btn--*`, `.chip`, `.segmented`, `.meter`, `.field`, `.sheet`, `.empty`, `.callout`…), `shell.css` (page frame, tab bar, sidebar, sheets as fixed overlays), `screens/<screen>.css` (one per screen, class names identical to the design; `system.css` = prompts, gates, festive). All imported from `app/globals.css`, which also keeps a few legacy Tailwind aliases (`bg-card`, `text-muted-foreground`…) mapped onto v2 tokens. Colours only from tokens; never `tabular-nums`; one primary button per view.
- **React layer** `components/kit/index.tsx`: `Page`, `PageHead`, `NavBar`, `Section`, `Caption`, `List`, `Row`, `IconBtn`, `Switch`, `Segmented`, `ChipFilters`, `Meter`, `StatTiles`, `Empty`, `Callout`, `Sheet` (vaul). Tab roots use `<Page tabbed>`, sub-pages `<Page>` + `<NavBar>`.
- **Icons**: Solar only, via `components/ui/Icon` (`<Icon name="solar:wallet-bold" />`), rendered from the bundled `lib/icons/solar-subset.json` (offline, no fetch). Names must be string literals: `scripts/icons/build-solar-subset.mjs` collects them (runs before `dev`/`build`, or `npm run icons`) and fails on a name Solar lacks. Commit the regenerated JSON. Linear in nav/buttons, bold in row tiles.
- **Logo**: `components/brand/Brand.tsx` (`BrandMark`, `BrandWordmark`, `BrandLockup`, `currentColor`). `node scripts/brand/build-icons.mjs` regenerates every app icon, favicon and splash from `public/brand/`. Never use another logo image.
- **Fonts**: Bricolage Grotesque for titles only (next/font, `--font-bricolage` → `--font-display`); body is the system font stack (`--font`). No icon font.
- **Themes**: light/dark via `next-themes` (`ThemeProvider` sets both `.dark` and `data-theme`); kit dark selectors are `[data-theme="dark"]`. No accent picker. Chart colours in `lib/theme/dataViz.ts` (`--cat-1..8`).
- Tailwind v4 (PostCSS plugin in `postcss.config.mjs`, no `tailwind.config.*`) is fine for one-off layout; prefer kit classes for anything the kit covers.
