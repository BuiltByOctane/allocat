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
CAP_SERVER_URL=http://192.168.1.20:3000/dashboard npx cap sync # point the shell at a LAN dev server (keep /dashboard: signed-out "/" redirects to grow.allocat.xyz, which opens in the phone browser)
```

Requires Android Studio JBR (JDK 21). Open `android/` in Android Studio to build/run the APK.

## Required env (`.env.local`)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # push, AI daily counter, /admin
ELEVENLABS_API_KEY=          # Voice log speech to text (app/api/ai/voice/session)
ANTHROPIC_API_KEY=           # all AI: Planner chat, Voice log, Bill log, insight/overspend texts
ADMIN_EMAILS=                # comma-separated allowlist for /admin; unset ⇒ 404
CRON_SECRET=                 # bearer token for /api/admin/cron/play-sync
PLAY_SA_JSON_B64=            # base64 service-account JSON for Play install stats
PLAY_BUCKET=                 # pubsite_prod_<id>
```

See `.env.example` for the full list (web push, FCM, PostHog).

**Function region**: `vercel.json` pins functions to `bom1` (Mumbai) because the Supabase project is in `ap-south-1`. Vercel's default (`iad1`) put every server render and server action two or three US-to-India round trips away from the database (about 250 ms each). Keep the two regions together if either moves.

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

Categories are fixed: Needs, Wants, Savings, Other (`lib/budget/fixedCategories.ts` — name, Solar icon, tone; `categoryIcon` / `categoryTone` honour them on Budget and Home). A new plan is made on an empty cycle by copying the nearest earlier cycle (carry machinery, `useCarrySource` / `useCarryBudget`) or "Start from scratch" (the four categories via `useSetupBudget`, then Edit mode); onboarding makes the first plan itself (`lib/budget/starterPlan.ts`: the amount split 50/30/20, 60/20/20 or 40/30/30 with starter items listed blank; the user sets each category total and its items in `lib/budget/planDraft.ts`, saved via `setupBudgetPlan`) unless the user skips; a past cycle can "Copy to this month" (`components/budget/useCopyPlan.ts`: carry into an empty current cycle, else a merge via item mutations, `lib/budget/copyPlan.ts`). There are no budget templates any more (the `budget_templates` table is unused); the `template_id` / `template_item_id` columns are the durable SMS identity carry keeps, not templates. A category's total is its saved `allocated_amount`, or its items' planned sum when larger (`categoryTotals` in `lib/budget/assign.ts`); "not assigned" is the budget minus the category totals. Item edits only ever grow a saved total (`useSyncCategoryAllocation`); Edit mode is an iOS Settings-style list: budget total row, a segmented control picks one category, its total row, then its items (blue amounts with a pencil are editable; red minus or swipe left reveals Delete, `components/budget/SwipeRow.tsx`). Older budgets with other category names keep working. There is no 50/30/20 guide in Edit mode.

Changing the start day is the direct server action `setBudgetStartDay` (not queued): it re-plans server-side (a null day plans from 1), guards against a stale preview, and applies via the RPC `apply_budget_cycle_switch` — a first-time choice is always written, even when it changes no budget (`rpcPlanFor`). The native SMS mirror stamps `"YYYY-MM"` for start-day-1 calendar months (old-APK compatibility) and `"start|end"` otherwise. Deploy order: migration `20261028000000_budget_cycle_start_day.sql` before the web build.

### Routing

- `app/admin/*` — internal admin portal (see below). Outside `(app)` on purpose.
- `app/(app)/*` — protected app shell. Five tabs (`lib/nav/navItems.ts`): Home `/dashboard`, Budget `/budget`, AlloCat AI `/chat` (raised centre tab), Wealth `/wealth` (segmented Net worth / Debt / Goals via `?tab=`), Profile `/profile`. `/net-worth`, `/debt`, `/goals` only `redirect("/wealth?tab=…")` (kept for old links, push payloads, shortcuts); detail pages live under `/wealth/{asset,debt,goal,lent}/…`. SMS, transactions and notifications are Profile-owned sub-pages (`PROFILE_OWNED`); feedback and email live directly in Profile's Support section (there is no /support page). There is no Activity page and no Monthly report page (both removed in v2; nothing should link to `/activity` or `/reports`). Home has no first-run checklist and there is no quick-action dock (logging is the Home quick-log card). Layout wraps in `SyncProvider`, with mobile-first 480px frame and `md:` desktop layout.
- **Tab switching never waits for the router.** `components/nav/TabHost.tsx` (in the `(app)` layout, all platforms) renders the five tab screens itself on a tab root and drops the route's `children`. A tab tap calls `announceTabTap` (`lib/nav/pendingTab.ts`), TabHost paints that tab at once and the `<Link>` route change catches up in the background. Home, Budget, Wealth and Profile are warmed on idle and kept mounted in a hidden `<Activity>` (their effects re-run each time they are shown); the AI tab mounts only while active because `html:has(.chat-screen)` hides the tab bar. Navigation is tap only: there is no swipe pager and no scrub gesture on the tab bar. A new tab screen must be added to TabHost.
- `app/auth/*` — login / signup / oauth callback.
- `app/onboarding/page.tsx` — post-signup flow (`components/onboarding/OnboardingFlow.tsx`): welcome → monthly amount → payday (start day) → the Needs/Wants/Savings split → one screen per category (Needs → Wants → Savings: an editable category total that starts at its split share, starter items listed with no amounts to fill in, edit/remove/add; leftovers stay "not assigned", over blocks Next; category totals above the typed amount raise the monthly total) → optional Other (paid from unassigned money first, then raises the total; `lib/budget/planDraft.ts`) → "Start budgeting" → Android-only SMS permission step. "Skip for now" (Plan screen) creates no budget.
- `app/share-target/` — PWA Web Share Target route (manifest `share_target` posts here); it redirects to `/dashboard?shared=…`, where the Home quick-log card (`components/dashboard/QuickLogCard.tsx`) parses it with `lib/ai/parseSpend.ts`.
- `/chat` is the AI hub (`components/ai/ChatScreen.tsx`, allocat-design chat-modes.html): mode cards Chat, Voice log, Bill log, Budget planning. **Voice log** (`components/ai/voice/`, spec `docs/superpowers/specs/2026-12-20-voice-log-design.md`): `/api/ai/voice/session` mints an ElevenLabs single-use token (realtime `scribe_v2_realtime`; the spoken language comes from the screen's picker, `lib/ai/voice/languages.ts`: Auto sends none, a pick is saved on the device (`allocat-voice-lang`), sent as `languageCode` and named to Claude in the parse request; start, stop and error cues are Web Audio tones, `voiceSounds.ts`) so the browser streams the mic straight to ElevenLabs; each committed phrase posts the whole transcript to `/api/ai/voice/parse`, where Claude (`@anthropic-ai/sdk`, `claude-sonnet-5-5`, low effort, structured output) returns the spends, validated by `lib/ai/voice/spends.ts` (ids only from the items the client sent). Nothing is written until Allocate/Create, which go through `applyQuickSpend` / `useAddBudgetItem`; Undo deletes the ledger row (`useDeleteSms`, server reverses linked cascades). No daily limit (product decision): burst limit 6 sessions / 10 min, 12 parses per session (`lib/server/voiceSessions.ts`: signed session ids any instance can verify, HMAC with `VOICE_SESSION_SECRET` or the service-role key; the counter is per instance), parses coalesced on the client so only one is in flight, 60 s per recording. Kill switch `voice_enabled`. Needs `RECORD_AUDIO` (Android build 16+, `VOICE_MIN_BUILD`; older builds see "Update the app") and `Permissions-Policy: microphone=(self)` in `next.config.ts`. **Bill log** (`components/ai/bill/`, spec `docs/superpowers/specs/2026-12-21-bill-log-design.md`): upload a bill (photo / PDF) or a bank statement (PDF / CSV). The device reads the file (`readFile.ts`: canvas re-encode to 1600 px JPEG, pdf.js text with in-app password unlock, CSV), masks identifiers (`lib/ai/bill/mask.ts`) and posts images or text chunks to `/api/ai/bill/parse` (Claude, `ANTHROPIC_BILL_MODEL` default `claude-sonnet-5-5`, structured output, 20 reads / 10 min burst, no daily cap). Lines come back with a `kind` (spend, cash, investment, loan, card_bill, self_transfer, reversed); each goes to the budget cycle its date falls in (`lib/ai/bill/resolve.ts`), statements skip debits already in the ledger (`dedupe.ts`: same amount within a day, or rows sharing a write group `manual_<groupId>_<uuid>` / an SMS split's `original_amount`; checked against IDB plus `getLedgerRange`), and rows are grouped by item (`group.ts`). Allocate writes with the line's date (`applyQuickSpend` `occurredAt` + `groupId`): a bill row is one ledger row, a statement row one per debit, or allocates a matching pending SMS row instead. Kill switch `bill_enabled`. The Android camera input needs no `CAMERA` permission (Capacitor opens the camera app when it is undeclared): do not declare it. The plan is for the AI tab to do more than chat (voice and bill logging, budget planning, and making changes to the user's data), so new AI features land here as modes.
- `app/api/ai/chat/route.ts` — the **AI Planner** (spec `docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md`, Part 2). Claude (`aiModel("chat")`, effort medium, streaming, server-side refusal fallback) runs a tool loop on the server: read tools (`lib/server/planner/readTools.ts`: overview, cycle by offset, spend search, goals, debts, net worth, history; user-scoped Supabase, every id they return is remembered) and `propose_changes` (`lib/ai/planner/changes.ts`: validated against what was read, max 40 changes, 5 deletes, only items without spends). Our own SSE events (`lib/ai/planner/events.ts`: status, text, card, done, error). The phone applies a card through the normal hooks after re-checking it (`components/ai/planner/useApplyCard.ts`, `cardState.ts`), with Undo; conversation history is device-only (IDB `ai_chat`, v21) and each request carries a note of unsynced queue items. Guards (prompt extraction, off-topic) run before `requireAi("chat")`. Kill switch `planner_enabled`. Chat opens `PlannerScreen` (thread "chat": questions about your money, changes by card); Budget planning runs an interview, then shows the plan in its own Planner conversation (thread "plan", ids prefixed `plan:`, `components/ai/planner/threads.ts`), so planning never appears in or clears Chat. Every mode opened on the AI tab stays mounted while the tab is open: back parks it (a reply keeps streaming, the mic stops), the card continues it, and each mode's New chat / Start over clears only that mode. **Budget planning interview** (`components/ai/plan/PlanInterview.tsx`, spec `docs/superpowers/specs/2026-12-21-budget-planning-interview-design.md`): step 0 picks the cycle (`planTargets`: this cycle, adjusted, plus the next cycle; only this cycle, as a fresh plan, when it has none), `/api/ai/plan/questions` reads the cycles, history, goals and debts and has Claude write 4 to 6 questions about them (`lib/ai/planner/questions.ts`: schema, prompts, `validateQuestions`, `composeSeed`), the user answers one per screen plus a fixed "Anything else I should know?", and the Planner starts a new conversation seeded with the answers (it replies with 2 to 4 suggestions, then one card, items only). A free account's one chat try covers the whole flow: the questions call mints a plan token (`lib/server/planTokens.ts`, 30 min, 4 uses, per-instance counter) that question retries and the seeded Planner request (`planToken`) send instead of spending another try.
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

### Monetization: AI is Premium

Everything that is not AI is **free**. Every AI feature (Planner chat, Voice log, Bill log, the Claude-written weekly insight and overspend texts) is **Premium** (decision 2026-12-21, spec `docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md`). Premium is a Google Play subscription (monthly ₹199 / yearly ₹1,799, intro and founder offers) bought through **Adapty** in the Android app (build 17+, `lib/native/billing.ts`), plus consumable credit packs for subscribers; an admin can still grant Premium per account (`/admin/users/[id]`, `lib/admin/aiActions.ts`). Full setup, product ids and go-live checklist: `docs/premium-billing.md`. Premium spends **credits** (`lib/premium/plans.ts`: 150 a month, 30 a day; voice 1, bill 2, chat 3, planning 6, statement 15; a Bill log chat message 1, charged to the `chat` feature so a free account spends a Chat try, `app/api/ai/bill/chat`) via the atomic RPC `take_ai_credits`; `requireAi` returns `refund()` and routes give credits back when the AI call failed. Our server decides Premium: `/api/premium/sync` and the Adapty webhook (`/api/adapty/webhook`) re-read the Adapty profile (`lib/server/premiumSync.ts`) into `premium_subscriptions` / `credit_packs` / `credit_accounts` (migration `20261222000000_premium_billing.sql`, deploy BEFORE the web build). A subscription belongs to the first account that claims it (`claim_subscription` / `subscription_owners`, migration `20261224000000_subscription_owners.sql`, deploy BEFORE the web build), because Adapty shares a purchase with every login on the same Google account. Nothing is sold until the `billing_enabled` runtime flag is on. MainActivity is `singleTop` (a Play purchase is cancelled under `singleTask`); the OAuth deep link lands on `AuthRedirectActivity`. Free accounts see the AI cards locked with one small free try each (`AI_TRIAL_LIMITS` in `lib/ai/access.ts`: chat 5 messages, voice 1 recording, bill 1 document).

- **Server check**: every AI route calls `requireAi(feature)` (`lib/server/aiAccess.ts`) after its guards: Premium passes; otherwise the atomic RPC `take_ai_trial` spends a try; otherwise 402 `{ error: "premium_required", feature }`. A failed check refuses (fail closed). Voice log: the try is the recording (`ref` = signed session id; its parses are free). Bill log: the first read mints a signed document token (`lib/server/billDocs.ts`, 15 min, 8 reads) the later chunks send back; a client-invented id is never trusted.
- **Tables** (migration `20261221000000_ai_premium.sql`, deploy it BEFORE the web build or every AI request returns 402): `ai_entitlements` and `ai_trials` (users read their own rows; only the service role writes), `ai_cost_log` (admin only, via `record_ai_cost`; `recordAiCost()` after every Claude call). The older `ai_usage` / `increment_ai_usage` stays as a plain message counter for the admin numbers. There is no daily cap; `daily_ai_messages` is unused.
- **Client**: `/api/ai/access` + `useAiAccess()` (`components/ai/premium/`), `lockState()` for card badges, `PremiumSheet` ("Request access" writes a feedback row). Any 402 opens the sheet.
- All AI runs on the Claude API (`lib/server/claude.ts`: `claude()`, `aiModel(feature)` default `claude-sonnet-5-5`, with `ANTHROPIC_{CHAT,VOICE,BILL,NOTIFY}_MODEL` overrides, `askClaudeJson` for small structured texts).
- Founder pricing (the `premium_founder` Adapty placement) is decided by a `founding_members` row, read with the service role in `getPremiumState`. Never gate anything on `profiles.founding_member_since` / `is_supporter` / `supporter_since`: they sit on a user-updatable row; trigger `profiles_keep_server_columns` (migration `20261223000000_profiles_server_columns.sql`, deploy before the web build) keeps client roles from changing them. `supporters` stays as historical data, unread by the app.

### Admin portal (`/admin`)

Internal-only insights + operations. Plain RSC + server actions — **no React Query, no Dexie**; the offline-first stack is for the user app and must not leak in here.

- **Access**: `lib/admin/guard.ts` → `requireAdmin()`. Email allowlist from the server-only `ADMIN_EMAILS`; a non-admin gets `notFound()` (404, not 403 — `/admin` should not advertise itself). Call it at the top of **every** page, server action and route handler; a layout check does not protect an independently addressable server action. `/admin` is also in the protected-prefix list in `lib/supabase/middleware.ts`.
- **Reads**: `lib/admin/queries.ts` (`server-only`) via `createServiceClient()` — RLS is uniformly "own row", so cross-user reads have no other path. Aggregates are Postgres functions (`admin_overview`, `admin_daily_series`, `admin_user_search`, `admin_user_detail`, `admin_feature_usage`) in `supabase/migrations/20260908000000_admin_portal.sql`, all `security definer` with EXECUTE revoked from `public, anon, authenticated`. supabase-js has no GROUP BY / COUNT DISTINCT — that is why they exist.
- **Writes**: `lib/admin/actions.ts`. New tables (`landing_events`, `play_install_stats`, `push_campaigns`) have RLS on with **zero policies**, i.e. service-role only, matching `supporters`.
- Pages: overview, growth (funnel + Play installs), users (+ detail, delete/force-signout/test-push), support (feedback inbox), broadcast, config.
- Charts are two inline-SVG components in `components/admin/charts/` — do not add a charting library.

**Active-user signal**: `activity_logs` records mutations only, so a user who opens the app daily just to read is invisible there. `touchLastSeen()` (`lib/actions/profile.ts`), called once per UTC day from `SyncProvider` and gated on a `localStorage` day key, writes two things: `profiles.last_seen_at` (for display on a user's detail page) and a row in **`user_active_days` (user_id, day)** — the actual DAU history. All DAU/WAU/MAU counts and the daily series read `user_active_days`; `last_seen_at` is a single overwritten column and **cannot** answer "how many were active on day X" (past buckets drain as users return). `activity_logs` distinct-users stays as the separate "engaged" number. Caveat: `SyncProvider` only mounts under `app/(app)/*`, so `/onboarding`, `/auth` and `/legal` do not count as activity.

**Platform (`profiles.last_app_mode`)**: written by that same daily `touchLastSeen()` call, from `Capacitor.isNativePlatform()`. It **must** be stamped client-side — the native shell is a Capacitor WebView of this same app, so `login()` and `/auth/callback` see an identical server request from both platforms and cannot distinguish them. Both previously hardcoded `'web'`, which made the column meaningless; that code and the old `updateAppMode()` action are gone. Do not reintroduce a server-side platform guess.

**Runtime flags** (`lib/config/flags.ts`, stored in `app_config.flags` jsonb): `ai_enabled`, `sms_enabled`, `daily_ai_messages`, `analytics_enabled`, `voice_enabled`, `bill_enabled`, `planner_enabled`, `billing_enabled` (the only one that defaults off). These exist because every `NEXT_PUBLIC_*` switch is inlined at build time and the thing needing a kill switch is usually an already-shipped Android build. Read server-side via `getServerFlags()` (60s memo, fails open) and client-side via `useAppFlags()`.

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

Server actions write to `activity_logs` via `lib/server/activity-logger.ts` (`logActivity` + `fmt` for INR formatting). There is no in-app Activity screen any more; the log still feeds the admin "engaged users" number, the debt payment history (`useDebtPayments`) and the IDB `activity_logs` table, so keep writing it. Likewise the `reports` table has no screen: the AI chat context still reads saved notes and `SyncEngine` still drains queued `upsertReport` ops. Per memory: the SQL migration for the `activity_logs` table still needs to be run on Supabase if missing.

### Native Android + SMS transaction tracking (Android-only)

The native app runs in **remote-URL WebView mode** (`capacitor.config.ts`): the shell loads the deployed Next.js app over the network, so SSR, server actions and the offline-first IDB layer work unchanged — no web assets are bundled (`webDir: "native-shell"`, a one-file stub, is a CLI formality; pointing it at `public/` packed 7 MB of unused images into the APK). Release builds run R8 (`minifyEnabled` + `shrinkResources`); keep rules for our code, Capacitor and the Adapty plugin are in `android/app/proguard-rules.pro`, so a new native plugin or reflection-loaded class needs a rule there. `components/pwa/NativeShell.tsx` calls `SplashScreen.hide()` once mounted (auto-hide is disabled so users don't see a blank WebView during load).

The core native feature reads incoming bank/UPI **transaction** SMS and auto-categorizes spends. Full design in `docs/sms-feature.md`. Pipeline:

1. **Native receiver** (`android/app/src/main/java/app/allocat/mobile/`) — `SmsTransactionReceiver` fires even when the app is killed. `SmsFilter` applies an on-device financial-only gate (Play SMS-policy compliance). Messages are queued in `SmsQueue` (SharedPreferences); if the WebView is foregrounded, a `smsReceived` event is emitted. When app is closed, `SmsParser` (a Java port of the TS parser) + `SmsNotifier` post a transaction notification directly. **Only `RECEIVE_SMS` is declared — the app never reads the existing inbox (`READ_SMS` is intentionally absent).**
2. **JS bridge** — `components/pwa/SmsBridge.tsx` (native-only) listens for live events and drains the queue silently on open (native already notified). It mirrors merchant rules / quick-allocate targets / notif config into native via the `SmsReader` Capacitor plugin (`lib/native/SmsReader.ts`).
3. **Ingest** — `lib/sms/ingestClient.ts` parses on-device (`lib/ai/parseSmsTransaction.ts`, regex, **no LLM/network** — removed for Play compliance), matches a learned `merchant_rules` row (`lib/sms/match.ts`, exact > contains > regex), writes an optimistic `sms_transactions` IDB row, and enqueues a sync INSERT. **Privacy: only extracted fields + a hashed dedupe key sync to the server; the raw SMS body/sender stay on-device.** Only debits are tracked; credits are ignored.

**iPhone capture (PWA, no native app)**: a Shortcuts "Message" automation POSTs the bank SMS text to `app/api/shortcut/sms/route.ts`, authenticated by a per-user key (`shortcut_keys`, hash only). Parsed server-side in memory, never stored; lands as a pending row that `ShortcutReconciler` auto-allocates on next open via `reapplyRulesToPending`. Setup card `components/sms/ShortcutSetup.tsx`, public guide `/guides/iphone-sms`. Details in `docs/sms-feature.md`.

Keep `SmsParser.java` regex in sync with `lib/ai/parseSmsTransaction.ts` (both are documented as needing to match). Notifications go through `lib/native/notify.ts` (`notifyLocal`, no-op on web); sounds in `android/app/src/main/res/raw/` mapped by `lib/native/notifSounds.ts`.

### PWA

**Serwist** (`@serwist/next`), not next-pwa. The service worker source is `app/sw.ts`, configured via `serwist.config.js`; `npm run build` runs `serwist build` after `next build`. Disabled in dev. Manifest at `app/manifest.ts` (includes `share_target` and shortcuts). Install prompt UI in `components/ui/InstallPrompt.tsx`.

## No em dashes

Never use the em dash character (U+2014) or `&mdash;` anywhere in the app: UI copy, notifications, error messages, AI prompts, comments, tests, Android sources. Use a period, comma or colon (in code comments a plain hyphen is fine). `lib/text/noEmDash.test.ts` scans `app/`, `components/`, `lib/`, `scripts/` and `android/app/src/main` and fails on any occurrence; code that must match the character writes `\u2014`. Text the app did not write (AI chat replies, model-written insights and summaries) goes through `noEmDash()` from `lib/text/noEmDash.ts` before it is shown, and every AI prompt tells the model not to use it.

## Git commit messages

Keep commit messages short and precise. No detailed explanations/bodies needed for routine commits — a single concise subject line is enough.

## Path alias

`@/*` → repo root (see `tsconfig.json`). Use it for all internal imports.

## Design system

v2 iOS-style kit. Design source of truth: `../allocat-design` (static HTML mockups + page CSS; rules in `../allocat-design/KIT.md` — read it before UI work).

- **CSS kit** in `app/kit/`: `tokens.css` (colours, glass, type, radii, motion), `ui.css` (shared components: `.card`, `.list > li > .row`, `.btn--*`, `.chip`, `.segmented`, `.meter`, `.field`, `.sheet`, `.empty`, `.callout`…), `shell.css` (page frame, tab bar, sidebar, sheets as fixed overlays), `screens/<screen>.css` (one per screen, class names identical to the design; `system.css` = prompts, gates). All imported from `app/globals.css`, which also keeps a few legacy Tailwind aliases (`bg-card`, `text-muted-foreground`…) mapped onto v2 tokens. Colours only from tokens; never `tabular-nums`; one primary button per view.
- **React layer** `components/kit/index.tsx`: `Page`, `PageHead`, `NavBar`, `Section`, `Caption`, `List`, `Row`, `IconBtn`, `Switch`, `Segmented`, `ChipFilters`, `Meter`, `StatTiles`, `Empty`, `Callout`, `Sheet` (vaul). Tab roots use `<Page tabbed>`, sub-pages `<Page>` + `<NavBar>`.
- **Icons**: Solar only, via `components/ui/Icon` (`<Icon name="solar:wallet-bold" />`), rendered from the bundled `lib/icons/solar-subset.json` (offline, no fetch). Names must be string literals: `scripts/icons/build-solar-subset.mjs` collects them (runs before `dev`/`build`, or `npm run icons`) and fails on a name Solar lacks. Commit the regenerated JSON. Linear in nav/buttons, bold in row tiles.
- **Logo**: `components/brand/Brand.tsx` (`BrandMark`, `BrandWordmark`, `BrandLockup`, `currentColor`). `node scripts/brand/build-icons.mjs` regenerates every app icon, favicon and splash from `public/brand/`. Never use another logo image.
- **Fonts**: Bricolage Grotesque for titles only (next/font, `--font-bricolage` → `--font-display`); body is the system font stack (`--font`): SF Pro on Apple, Segoe UI on Windows, and Inter (next/font, `--font-inter`) on Android and the rest instead of Roboto, so Android matches the SF design (SF Pro cannot ship to Android). No icon font.
- **Themes**: light/dark via `next-themes` (`ThemeProvider` sets both `.dark` and `data-theme`); kit dark selectors are `[data-theme="dark"]`. No accent picker. Chart colours in `lib/theme/dataViz.ts` (`--cat-1..8`).
- Tailwind v4 (PostCSS plugin in `postcss.config.mjs`, no `tailwind.config.*`) is fine for one-off layout; prefer kit classes for anything the kit covers.
