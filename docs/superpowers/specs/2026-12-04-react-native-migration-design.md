# AlloCat native app — Next.js → Expo (React Native) migration design

Date: 2026-12-04 · Status: draft for approval

## 1. Intent

AlloCat today is a Next.js 16 web app. The Android app is a Capacitor shell that loads
`https://allocat.xyz/dashboard` over the network, so it is a web page in a WebView. We are
replacing it with a real native app (Expo / React Native) for **Android and iOS**.

Why:
- **Performance** — UI bundled on-device, native screens, SQLite instead of IndexedDB, no
  remote page load on cold start.
- **Base for the redesign** — the team is redesigning the app, but only part of it. The
  redesign is drawn on top of the *current* UI, so the native app must first be a **full 1:1
  reproduction** of today's screens and behaviour. The redesign is then applied on this
  codebase and that is what ships to users.
- **Cost** — stop paying for Next.js in production. The backend becomes Supabase only.
- **iOS** — ship a real iPhone app (today iPhone users only have the PWA).

Users: ~150 active. They will be **force-updated**; a **one-time re-login is acceptable**.
Their server data (Supabase) is untouched, so after login everything is there as before.

## 2. Goals / non-goals / anti-goals

**Goals**
1. Native Expo app, Android + iOS, reproducing every user-facing screen, sheet, flow and
   behaviour of `app/(app)/*`, `app/auth/*`, `app/onboarding`, the offline-first sync, and the
   Android SMS capture — visually 1:1 (see §9 for the definition).
2. All Next.js server actions (`lib/actions/*`, ~96 exported functions, ~5.3k lines) and
   API routes replaced by Supabase: direct table calls, Postgres RPCs, Edge Functions.
3. Ship on the **existing Play listing**: same package `com.octane.allocat`, same signing,
   `versionCode` ≥ 15.
4. New iOS app on the App Store.
5. Retire the Next.js production deployment after cutover.

**Non-goals (this project)**
- The redesign itself (comes after, on this codebase).
- Payments. Plan: **yearly in-app subscription** via Play Billing / Apple IAP, later. Only
  requirement now: nothing in the design blocks it (entitlement read from a server table).
- Self-hosting Supabase (later, when the free tier is outgrown).
- New features. Admin portal in the native app. Updates to the web app.

**Anti-goals (failure even if it "works")**
- Any user's data differs, is lost, or budget/period maths gives different numbers than web.
- Any secret (service-role, OpenRouter, FCM, VAPID, Play SA) present in the app bundle.
- SMS behaviour that breaks Play SMS policy (`READ_SMS`, raw SMS body leaving the device).
- Old Android users stranded on a dead WebView with no path to update.

## 3. Current system (what is being migrated)

- `app/` 31 pages; user-facing: dashboard, budget (+ `[categoryId]`), transactions, debt,
  goals, net-worth, reports, activity, notifications, profile, sms, support, whats-new,
  auth/login, auth/signup, onboarding. Web-only (not migrated): `admin/*`, `legal/*`,
  `guides/*`, landing `page.tsx`, `~offline`.
- `components/` 144 files / ~24k lines, Tailwind v4 (~2.5k `className`s), design tokens +
  runtime accent system in `app/globals.css` + `lib/theme/*`.
- `lib/` ~33k lines. Pure TS worth porting near-verbatim: `lib/budget` (period maths),
  `lib/sms` (parser, matcher), `lib/ai/parseSmsTransaction.ts`, `lib/ai/parseSpend.ts`,
  `lib/utils`, `lib/types`, `lib/currency`, `lib/number-format.ts`, `lib/analytics/sanitize.ts`,
  `lib/sync` core rules (errors, superseded-write collapsing, batching).
- Offline-first stack: Dexie (IDB, schema v20, tables in `lib/db/AllocatDB.ts`) → hydrate
  with delta watermarks (`lib/db/hydrate.ts`, `TABLE_SPECS`) → React Query prefetch →
  mutation queue + `SyncEngine` (`lib/sync/SyncEngine.ts`) dispatching to server actions.
- Supabase: 27 tables, RLS on all, 13 triggers, 17 functions, RPCs `sync_manifest`,
  `apply_budget_cycle_switch`, `increment_ai_usage`; storage bucket `whats-new`; auth =
  email/password + Google OAuth. No realtime, no edge functions today.
- Only `lib/actions/auth.ts`, `founding.ts`, `push.ts` use the service role. All other
  actions already run as the user under RLS.
- Android native: 16 Java files (~1.5k lines) in `android/app/src/main/java/com/octane/allocat/`
  — SMS receiver, filter, parser (Java port of the TS parser), queue/rules/targets/config in
  SharedPreferences, notifier. Permissions: `RECEIVE_SMS`, `BROADCAST_SMS`. No `READ_SMS`.
- Capacitor plugins in use: app, browser, haptics, keyboard, local-notifications,
  push-notifications, splash-screen, SystemBars, custom `SmsReader`.

## 4. Approaches considered (backend for the native app)

Server actions cannot be called from React Native, and Next.js is being retired.

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **All on Supabase**: simple CRUD from the app via supabase-js under RLS; multi-step atomic writes as Postgres RPCs; anything needing a secret as Edge Functions; cron via `pg_cron` | Zero extra infra/cost, fastest (phone → Supabase), moves with self-hosted Supabase. Cost: ~5.3k lines of action logic re-homed across app / SQL / Deno TS |
| B | Small Express API reusing action code, Bearer auth, on a VPS | Least rewrite, but a server to pay for, secure and monitor, extra hop |
| — | Everything in the app, no RPCs | Rejected: partial multi-step writes from an offline queue would corrupt balances |

Security of A was reviewed with the user: the publishable key + user JWT are already in the
web client today, so RLS — not server actions — is and remains the boundary. A closes the
gaps where validation lived only in server actions (§7.3).

Frontend: **Expo / React Native** (user's choice; free — SDK is MIT, builds can run locally).

## 5. Target architecture

```
allocat-app/  (new Expo project, sibling of allocat-web)
  app/                 Expo Router routes mirroring app/(app)/*, auth/*, onboarding
  src/components/      1:1 ports of components/*
  src/shared/          pure TS copied from allocat-web/lib (budget, sms, utils, types, …)
  src/data/            SQLite schema + repositories (replaces Dexie), hydrate, prefetch
  src/sync/            SyncEngine port; dispatch → supabase-js / RPC / Edge Function
  src/hooks/           read + mutation hooks (same query keys as web)
  src/providers/       Query, Sync, Theme, Accent, Currency, QuickAction, Auth
  src/native/          JS wrappers for native modules
  modules/sms-reader/  Expo local module (Android) — reuses the Java SMS code
  plugins/             Expo config plugins (SMS receiver/permissions, notif channel, sounds)
allocat-web/supabase/
  migrations/          new: hardening + RPCs (continues the existing migration history)
  functions/           new: Edge Functions
```

Shared code is **copied**, not a shared package: the web app is frozen, so there is nothing
to keep in sync.

### 5.1 Stack decisions

| Concern | Web today | Native |
|---|---|---|
| Framework / routing | Next.js App Router | Expo (latest stable SDK), Expo Router, TypeScript, Hermes, New Architecture |
| Build | Vercel + Capacitor | Expo prebuild (CNG) + dev client; local Gradle/Xcode builds or EAS |
| Styling | Tailwind v4 + CSS vars | NativeWind (Tailwind classes) + token vars for accent × light/dark |
| Server state | TanStack Query 5 | TanStack Query 5 (same keys, same `staleTime: Infinity` default) |
| Local DB | Dexie / IndexedDB | expo-sqlite, same table set + `sync_queue`, `id_map`, `sync_meta` |
| Small prefs (localStorage) | `allocat-*` keys | react-native-mmkv, same key names |
| Auth session | `@supabase/ssr` cookies | supabase-js, session in encrypted storage (AES key in expo-secure-store, ciphertext in MMKV — SecureStore alone has a ~2 KB value limit) |
| Bottom sheets (vaul) | vaul | @gorhom/bottom-sheet |
| Animation (motion) | motion | react-native-reanimated |
| Charts (inline SVG) | SVG | react-native-svg (same paths) |
| Lottie | dotlottie-react | lottie-react-native |
| Markdown | react-markdown | react-native-markdown-display |
| Emoji picker | emoji-picker-react | rn-emoji-keyboard |
| Icons / fonts | lucide-react, Material Symbols, Hanken Grotesk, Bricolage Grotesque, JetBrains Mono | lucide-react-native, Material Symbols font, same fonts via expo-font |
| Tour (driver.js) | driver.js | custom spotlight tour reusing `lib/tour/tourSteps.ts` content |
| Haptics / keyboard | Capacitor | expo-haptics, react-native-keyboard-controller |
| Notifications | Capacitor local + FCM; Web Push | expo-notifications (local + device FCM/APNs token) |
| Splash / system bars | Capacitor | expo-splash-screen, edge-to-edge (expo-system-ui / edge-to-edge) |
| Share target (PWA) | `app/share-target` | Android share intent (expo-share-intent) → `parseSpend` |
| Analytics | posthog-js | posthog-react-native, same anonymous contract + `sanitizeProps` |

### 5.2 Data layer and sync

- SQLite tables mirror `AllocatDB.ts` v20 one-to-one (same columns, JSON for nested
  fields). A thin repository API mirrors the Dexie calls the hooks use, so hook logic ports
  with minimal change.
- `hydrate` ports `TABLE_SPECS`, watermarks, id-only deletion sweep, first-pull truncation,
  per-table failure isolation, user-switch wipe and the generation-counter cancellation —
  unchanged semantics, now via supabase-js directly (plus `sync_manifest` RPC).
- `SyncEngine` keeps: optimistic write → enqueue, `temp_` ids + `id_map`, transient vs real
  failure split, infinite capped backoff for no-verdict errors, `MAX_RETRIES = 3` + rollback,
  bulk ops (`sms_transactions:INSERT`), superseded-UPDATE collapsing, one refresh per drain.
  Only the `dispatch` targets change: each `(table, operation)` maps to a supabase-js call or
  an RPC instead of a server action.
- Network/foreground: drain on app foreground (AppState) and on connectivity regain (NetInfo),
  replacing the browser `online`/visibility events.

### 5.3 Re-homing the server actions

Every exported action is classified into exactly one bucket (the plan produces the full
table):

1. **Client direct** — single-table reads/writes valid under RLS (most of profile, goals,
   categories, asset-categories, budget-templates, feedback, reads in dashboard/reports/
   insights/monthly-summary, whats-new read, activity-log reads).
2. **RPC** (Postgres, `security invoker`, inside one transaction) — anything that touches
   more than one row/table or cascades: SMS ingest (single + bulk) → budget item spend →
   linked asset/debt → activity log; quick-log spend; split / reverse transaction; debt
   payment; goal achieve; budget item `actual_amount` changes; budget creation/carry; the
   compare-and-swap paths in `lib/actions/concurrency.ts`. Activity logging
   (`lib/server/activity-logger.ts` + `fmt`) moves into these RPCs. Existing
   `apply_budget_cycle_switch` / `sync_manifest` stay.
3. **Edge Function** (Deno TS, secrets in Supabase function secrets) —
   - `ai-chat` (OpenRouter streaming; off-topic guard; `buildFinancialContext`;
     `increment_ai_usage` daily cap enforced here; burst limit)
   - `shortcut-sms` (iPhone Shortcuts endpoint, per-user hashed key; port of
     `lib/server/shortcut-ingest.ts`)
   - `claim-founding` (service role, `founding_offer_open` check, idempotent)
   - `delete-account` (service role `auth.admin.deleteUser`)
   - `register-push` / push sends needed by user flows (FCM HTTP v1 port of `lib/server/fcm.ts`)
   - `track`, `waitlist` (anonymous landing beacons, allowlisted)
   - `play-sync` (nightly via `pg_cron` + `pg_net`)
4. **Dropped** — Web Push / VAPID paths (no native web push), `notifyUser` server push for
   SMS spends (native already notifies locally; this was web-only), PWA install/SW code,
   cookie/middleware auth.

Admin-only actions (`lib/admin/*`) are **not** re-homed: the admin portal stays in
`allocat-web` and is run locally (see §8) with the service role.

## 6. Native features

### 6.1 Android SMS capture
- Expo local module `modules/sms-reader` (Android only) contains the existing Java classes
  with the same package `com.octane.allocat` and the **same SharedPreferences names and
  keys**, so anything queued by the old APK survives the update and drains on first launch.
- JS API mirrors `lib/native/SmsReader.ts` (events `smsReceived`, queue drain, mirror of
  merchant rules / quick-allocate targets / notif config / blocklist).
- Config plugin injects: `RECEIVE_SMS` + `BROADCAST_SMS` permissions, the receiver (with the
  same priority intent-filter), notification sounds in `res/raw`, `ic_notification`.
- Ingest pipeline (`lib/sms/ingestClient.ts`) ports as-is: on-device regex parse, rule
  match, optimistic row, enqueue. Raw body/sender never leave the device. `SmsParser.java`
  and the TS parser stay in sync (existing tests port).

### 6.2 Notifications
- Channel id stays `allocat-broadcast-v2`; small icon + colour `#F4A340`; sounds from
  `lib/native/notifSounds.ts`.
- Device push token → `fcm_tokens` (existing table). Android = FCM token; iOS = APNs via FCM
  (needs APNs key in Firebase). `google-services.json` reused; add `GoogleService-Info.plist`.
- Local notifications: SMS spend alerts, debt reminders (`lib/native/debtReminders.ts`),
  notification inbox (`notifications` screen) stored in SQLite.

### 6.3 Auth
- Email/password via supabase-js (unchanged accounts, passwords keep working).
- Google: native Google Sign-In → `supabase.auth.signInWithIdToken`. Needs an Android
  OAuth client registered with the **Play app-signing SHA-1** (Play Console → App integrity)
  plus the upload/debug SHA-1s, and an iOS OAuth client. Fallback if that is blocked:
  browser OAuth with expo-web-browser and the existing `com.octane.allocat://auth` scheme.
- **Sign in with Apple on iOS** (App Store rule 4.8, because Google login is offered):
  expo-apple-authentication → `signInWithIdToken`; enable Apple provider in Supabase.
- Force update: app reads `app_config` (`min_android_version_code`, add
  `min_ios_build`, `update_message`, `flags`) directly from Supabase; `ForceUpdateGate`
  ports. Runtime flags (`useAppFlags`) read the same row.

### 6.4 iOS
- Same app, no SMS module (iOS has no SMS API). iPhone capture stays the Shortcuts flow,
  now pointing at the `shortcut-sms` Edge Function (or the proxied `allocat.xyz` URL, §8);
  the native app can show the key/setup card instead of the token-paste step.
- Bundle id: `com.octane.allocat` (proposed). Requires Apple Developer Program.

## 7. Backend changes (Supabase)

### 7.1 Migrations
New SQL migrations in `allocat-web/supabase/migrations/` continuing the existing history:
RPCs (§5.3 bucket 2), hardening (§7.3), `app_config.min_ios_build`, `pg_cron` job for
play-sync.

### 7.2 Edge Functions
In `allocat-web/supabase/functions/`, deployed with the Supabase CLI. JWT verification on
by default; `shortcut-sms`, `track`, `waitlist` opt out and authenticate themselves.

### 7.3 Security hardening (required before the app writes directly)
- `profiles`: users may update only user-editable columns (column-level grants or a
  BEFORE UPDATE trigger). Server-owned columns (`founding_member_since`, `is_supporter`,
  `last_seen_at` if written by RPC, etc.) become service-role / RPC only.
- Every validation that lives only in a server action today (e.g. the debt update field
  whitelist, amount/sign checks, enum checks) moves into the DB: check constraints,
  triggers, or the RPC body.
- Every `security definer` function: checks `auth.uid()`, fixed `search_path`, EXECUTE
  revoked from `anon`/`public`. `increment_ai_usage` callable only by the service role.
- No secret in the app: only the Supabase URL + publishable key. Audit the built bundle.

## 8. Rollout and cutover

1. Build and verify the app against the production Supabase project (staging = a second
   free Supabase project seeded from a schema-only dump, for destructive testing).
2. Deploy migrations + Edge Functions. These are additive; the frozen web app keeps working
   because it still uses its own server actions and existing tables.
3. Android: Play internal testing → closed testing → staged production rollout of
   `versionCode` ≥ 15. iOS: TestFlight → App Store review.
4. Set `app_config.min_android_version_code` to the native build. The old Capacitor shell's
   `ForceUpdateGate` (served by the still-running Next.js `/api/app-config`) blocks old
   versions and sends users to Play.
5. Keep Next.js running until old-shell traffic is ~zero and the PWA users have moved, then
   retire it. Before retiring: point `allocat.xyz/api/shortcut/sms` and
   `allocat.xyz/api/track` at the Edge Functions (e.g. a Cloudflare rewrite) so existing
   iPhone Shortcuts and the landing-site beacon keep working; update `allocat-landing`.
6. Admin portal: run `allocat-web` locally (`next dev`) with the service role when needed.

Device-local data on the old WebView (pending sync queue, notification inbox, `allocat-*`
prefs) is **not** migrated — accepted with the re-login decision. Pending queue items
drain on their own while the old shell is online; native SMS queue survives (§6.1).

## 9. Definition of "1:1" and verification

- Every user-facing route, sheet, dialog, empty/loading/error/offline state, in light and
  dark, for every accent preset, matches the web app rendered at a phone viewport
  (390×844) side by side. Allowed differences: platform text rendering/antialiasing,
  native scroll physics, system dialogs, status/navigation bar handling.
- Behaviour parity: same numbers for every computed figure (budget totals, period ranges,
  net worth, debt repayable) — the ported pure-TS tests (vitest → jest-expo) must pass
  unchanged, and RPCs get SQL-level tests against a local Supabase (`supabase start`).
- Sync parity: offline create/edit/delete → reconnect → server state identical to what the
  web app would produce; multi-account switch wipes local data.
- SMS: real-device test on Android with bank SMS samples, app killed / backgrounded /
  foregrounded; Play pre-launch report clean.

## 10. Constraints

- Expo dev client / prebuild required (custom SMS module, IAP later) — Expo Go is not usable.
- iOS builds need Xcode on a Mac (or EAS); Apple Developer Program fee; App Store review.
- Play SMS permission declaration stays tied to the package; the new binary must keep the
  same core-use justification (default-SMS-not-required financial capture, `RECEIVE_SMS`
  only). Expect Play to re-review the declaration with the update.
- Supabase free tier limits (500 MB DB, 500k Edge Function invocations/month, 50k MAU)
  are ample at ~150 users; AI chat streaming counts against Edge Function limits.
- Upload keystore `allocat-upload.jks` must be used for every Play upload; Play App Signing
  status is unknown and must be checked before release.

## 11. Left to the builder

Exact library versions; SQLite access style (raw SQL vs a light query builder); component
folder structure inside `src/`; how the token system is expressed in NativeWind; the
per-action bucket table (produced in the plan from §5.3 rules); test layout.
