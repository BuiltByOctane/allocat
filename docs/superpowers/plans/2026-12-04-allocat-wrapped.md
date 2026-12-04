# AlloCat Wrapped 2026 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Year-end "AlloCat Wrapped 2026": in-app story slides of the user's year ending in a shareable 1080×1920 envelope card.

**Architecture:** A `security invoker` Postgres function aggregates the caller's 2026; a server action caches it in `wrapped_2026` with a rule-based persona and a share token. `/wrapped` renders graph-paper story slides from that payload; `/api/wrapped/card/[token]` renders the share PNG with `next/og` over pre-baked texture layers.

**Tech Stack:** Next.js 16 App Router, React 19, Supabase (Postgres + RLS), TanStack Query 5, `motion` 12, `next/og`, Vitest, Capacitor `@capacitor/browser`.

**Spec:** `docs/superpowers/specs/2026-12-04-allocat-wrapped-design.md` (mockups in `docs/superpowers/specs/2026-12-04-allocat-wrapped-mockups/`)

## Global Constraints

- Work on `main`; no feature branch (owner's call). Commit per task, single-line messages ending with the Co-Authored-By trailer.
- Year is hard-coded 2026. Entry window 2026-12-15 → 2027-01-15 (inclusive, local date). Share tokens expire after 2027-01-31.
- Share card: **no money amounts, names, merchants or category names**. Percentages, counts, persona, ≈time only.
- Any estimated number is prefixed with `≈`. Only time saved is an estimate. Minutes per auto-logged entry: **1.75**.
- Card/slide text colour is set explicitly (`#141210` / `#111113`); never inherit theme colours.
- Floating stickers never overlap text.
- Fonts: Fraunces (900/600), Archivo Black, Instrument Serif (+italic), Inter Tight (500–800). 3D assets: 3dicons.co premium (CC0). Logo: `allocat-marketing/logo/svg/allocat-logo-horizontal.svg`.
- Analytics props categorical only; events `wrapped_opened`, `wrapped_completed`, `wrapped_shared` (`method`: `share_sheet|download|browser`, `persona`: persona id).
- No new npm dependencies (`motion`, `next/og`, `@capacitor/browser` already available).
- Respect `prefers-reduced-motion`.

## Review Focus

1. **Brand-new user with almost no data** (joined last week, no cycles ended, no SMS) → slides show Intro + Reveal only; card shows "the fresh start." and hides empty blocks; no "0%" anywhere. Test in Task 3 (`buildSlides` / `cardBlocks` fresh-user case).
2. **Web/iPhone user with zero auto-logged SMS but manual spends** → hero block shows "312 spends · tracked with AlloCat this year" without ≈. Test in Task 3.
3. **Negative or huge percentages** (net worth fell; debt cleared > 100% from overpayment) → net worth shows "−8%" correctly signed or is hidden when < 0 on the card (card never shows a loss); debt % clamps to 100. Test in Task 2 (`formatPct`) and Task 3 (`cardBlocks`).
4. **Wrapped opened offline after first load / server action fails** → page renders cached payload; with no cache, a friendly retry state, never a blank screen. Test in Task 5 (`readWrappedCache` round-trip) + manual check in Task 7.
5. **Unknown/expired token or deleted user hitting the card URL** → 404, never a 500 or another user's card. Test in Task 6 (`resolveCardToken` with expired date / missing row).

---

### Task 1: Database migration

**Files:**
- Create: `supabase/migrations/20261204000000_wrapped_2026.sql`

**Interfaces:**
- Produces: table `public.wrapped_2026(user_id uuid pk, stats jsonb, persona text, share_token text unique, computed_at timestamptz)`; function `public.wrapped_2026_stats() returns jsonb` (keys exactly as `WrappedStatsRaw` in Task 2).

- [ ] **Step 1: Write the migration**
  - Table: RLS on, one policy `wrapped_2026_select_own` (`for select to authenticated using (user_id = auth.uid())`), no insert/update policies (service role writes). `on delete cascade` to `auth.users`.
  - Function `wrapped_2026_stats()`: `language sql stable security invoker set search_path = public`, `grant execute ... to authenticated`, revoke from `public, anon`. Reads only `auth.uid()` rows. Returns jsonb with keys:
    `cycles_total, cycles_on_plan, best_run_start, best_run_end, best_run_len, planned_total, category_count, top_categories (jsonb array of {name, planned} max 3 by planned desc), sms_logged, spends_tracked, debt_paid_2026, debt_owed_base, goals_reached, nw_base, nw_last, nw_span_days, joined_at, currency`.
  - Definitions (from spec Data table): cycles = `budgets` with `period_start` in 2026, `period_end < current_date`, Σplanned > 0, any `actual_amount > 0`; on-plan compares Σactual ≤ Σplanned over `budget_items` with `link_type is null`; best run = longest consecutive on-plan run ordered by `period_start` (gaps-and-islands). `sms_logged`: `source='sms'`, 2026, status not in (`ignored`,`duplicate`). `spends_tracked`: same without the source filter. Debt: payments = Σ `(metadata->>'amount')::numeric` from `activity_logs` `action_type='debt_payment_made'` in 2026 joined to `debts` of type `internal`/`external` on `metadata->>'debtId'`; base per debt = `coalesce(nullif(total_repayable,0), principal) − paid_before` where `paid_before` = first 2026 payment's `totalPaid − amount`, else current `total_paid`. Net worth: base = first snapshot with `snapshot_date >= greatest('2026-01-01', joined_at::date + 30)`, last = last 2026 snapshot, span = days between.
- [ ] **Step 2: Static check** — Run: `grep -c "security invoker" supabase/migrations/20261204000000_wrapped_2026.sql` → `1`. No local DB exists; the owner applies it in the Supabase SQL editor before deploy (Task 9 notes this).
- [ ] **Step 3: Commit** `feat(wrapped): wrapped_2026 table + stats function`

### Task 2: Stats parsing + formatting

**Files:**
- Create: `lib/wrapped/types.ts`, `lib/wrapped/format.ts`, `lib/wrapped/format.test.ts`

**Interfaces:**
- Produces:
  - `type WrappedStatsRaw` (jsonb shape from Task 1, all numbers possibly `null`/string).
  - `type WrappedStats = { cyclesTotal: number; cyclesOnPlan: number; bestRun: { start: string; end: string; len: number } | null; plannedTotal: number; categoryCount: number; topCategories: { name: string; planned: number }[]; smsLogged: number; spendsTracked: number; debtClearedPct: number | null; goalsReached: number; netWorthChangePct: number | null; joinedAt: string; currency: string }`
  - `parseStats(raw: unknown): WrappedStats` — numeric coercion, `debtClearedPct = round(paid/base*100)` clamped 0..100, null when base ≤ 0; `netWorthChangePct` null when span < 60, base ≤ 0 or either missing.
  - `formatTimeSaved(smsLogged: number): string | null` — minutes = n × 1.75; null when 0; `< 60` → `"≈{m} min"`; else `"≈{h} hrs"` (1 decimal below 10 h only if not whole, e.g. `"≈1.5 hrs"`, `"≈6 hrs"`, `"≈12 hrs"`); `"≈1 hr"` singular.
  - `formatPct(n: number, signed?: boolean): string` — `"38%"`, signed `"+21%"` / `"−8%"` (U+2212).

- [ ] **Step 1: Failing tests** in `format.test.ts`:
  - `formatTimeSaved(0) === null`; `formatTimeSaved(20) === "≈35 min"`; `formatTimeSaved(206) === "≈6 hrs"`; `formatTimeSaved(34) === "≈1 hr"`; `formatTimeSaved(52) === "≈1.5 hrs"`.
  - `formatPct(21, true) === "+21%"`; `formatPct(-8, true) === "−8%"`; `formatPct(38) === "38%"`.
  - `parseStats({...debt_paid_2026: 500, debt_owed_base: 400})` → `debtClearedPct === 100`; base 0 → `null`.
  - `parseStats` with `nw_span_days: 30` → `netWorthChangePct === null`; `nw_base: 1000, nw_last: 1210, nw_span_days: 90` → `21`.
  - `parseStats(null)` returns zeros/nulls without throwing.
- [ ] **Step 2: Run** `npx vitest run lib/wrapped/format.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `types.ts`, `format.ts`.
- [ ] **Step 4: Run** same → PASS.
- [ ] **Step 5: Commit** `feat(wrapped): stats parsing and formatting`

### Task 3: Persona, slides, card blocks

**Files:**
- Create: `lib/wrapped/persona.ts`, `lib/wrapped/slides.ts`, `lib/wrapped/persona.test.ts`, `lib/wrapped/slides.test.ts`

**Interfaces:**
- Consumes: `WrappedStats`, `formatTimeSaved`, `formatPct` (Task 2).
- Produces:
  - `type PersonaId = "steady_planner" | "debt_slayer" | "autopilot" | "goal_getter" | "climber" | "fresh_start" | "work_in_progress"`
  - `type Persona = { id: PersonaId; line1: string; line2: string; proof: string }`
  - `pickPersona(stats: WrappedStats, now: Date): Persona` — scores per spec table (thresholds 8 cycles, 25 %, 100 sms, 1 goal, 10 %), highest score ≥ 1 wins, ties by table order; else joined < 60 days → fresh start (`"first {weeks} weeks with AlloCat"`, min 1, singular "week"), else work in progress (`"the work"`/`"in progress."`, `"{spendsTracked} spends tracked this year"`).
  - `type SlideId = "intro" | "planned" | "top_categories" | "on_plan" | "auto_logged" | "debt" | "goals" | "net_worth" | "reveal"`
  - `buildSlides(stats: WrappedStats): SlideId[]` — intro + reveal always; others only when their stat is non-null and > 0 (`on_plan` needs `cyclesTotal > 0`; `auto_logged` needs `smsLogged > 0`; `net_worth` needs non-null).
  - `type CardStat = { kind: "on_plan" | "debt" | "net_worth"; value: string; label: string }`
  - `type HeroBlock = { kind: "time"; value: string; label: string } | { kind: "spends"; value: string; label: string } | null`
  - `cardBlocks(stats: WrappedStats): { stats: CardStat[]; hero: HeroBlock }` — on_plan `"83%"`/`"months on plan"` (round(onPlan/total×100)); debt `"38%"`/`"debt cleared"`; net_worth only when > 0, `"+21%"`/`"net worth"`. Hero: time when smsLogged > 0 (`"≈6 hrs"`, `"saved by AlloCat auto-logging your spends"`), else spends when spendsTracked > 0 (`"312 spends"`, `"tracked with AlloCat this year"`), else null.

- [ ] **Step 1: Failing tests**
  - persona: 10/12 cycles → `steady_planner`, proof `"on plan 10 of 12 months"`; debt 50 % + cycles 8 → `debt_slayer` (score 2 > 1); tie (cycles 8, sms 100) → `steady_planner`; joined 10 days ago, no data → `fresh_start` with `"first 2 weeks with AlloCat"`; joined 10 days ago with 150 sms → `autopilot`; joined 200 days ago, no qualifying data, 40 spends → `work_in_progress`, proof `"40 spends tracked this year"`; every `line2.length <= 12`.
  - slides: fresh user (all zero) → `["intro","reveal"]`; full data → all nine in order.
  - cardBlocks: smsLogged 0, spendsTracked 312 → hero `{kind:"spends", value:"312 spends"}`; both 0 → hero null; netWorthChangePct −8 → no net_worth stat; cyclesTotal 0 → no on_plan stat.
- [ ] **Step 2: Run** `npx vitest run lib/wrapped` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(wrapped): persona, slide and card selection`

### Task 4: Flag, window, gating

**Files:**
- Modify: `lib/config/flags.ts` (add `wrapped_open: boolean`, default `false`, doc comment), `lib/config/flags.test.ts`, `components/admin/ConfigForm.tsx` (toggle), `lib/supabase/middleware.ts` (`"/wrapped"` in `PROTECTED_PREFIXES`)
- Create: `lib/wrapped/window.ts`, `lib/wrapped/window.test.ts`

**Interfaces:**
- Produces: `WRAPPED_YEAR = 2026`; `isInEntryWindow(now: Date): boolean` (2026-12-15..2027-01-15 local); `isTokenLive(now: Date): boolean` (≤ 2027-01-31 UTC end of day); `needsRecompute(computedAt: string | null, now: Date): boolean` (null → true; computed before today (UTC date) and today ≤ 2026-12-31 → true; else false).
- [ ] **Step 1: Failing tests**: window edges (Dec 14 false, Dec 15 true, Jan 15 true, Jan 16 false); `isTokenLive` Feb 1 2027 false; `needsRecompute(null)` true; computed yesterday on Dec 20 → true; computed Dec 31 viewed Jan 2 → false; flags test asserts `DEFAULT_FLAGS.wrapped_open === false` and `parseFlags({wrapped_open:true}).wrapped_open === true`. Existing `middleware.test.ts` must still pass.
- [ ] **Step 2: Run** `npx vitest run lib/wrapped/window.test.ts lib/config lib/supabase/middleware.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(wrapped): wrapped_open flag and date window`

### Task 5: Server action + client hook

**Files:**
- Create: `lib/actions/wrapped.ts`, `lib/hooks/useWrapped.ts`, `lib/wrapped/cache.ts`, `lib/wrapped/cache.test.ts`
- Modify: `lib/analytics/client.ts` (add the three events to `AnalyticsEvent`), `lib/types/database.ts` (add `wrapped_2026` table + function types)

**Interfaces:**
- Consumes: Tasks 2–4; `getAuthedUser`, `createClient` (`lib/supabase/server.ts`); `createServiceClient` (`lib/supabase/service.ts`); `isAdminEmail` (`lib/admin/guard.ts`); `getServerFlags` (`lib/config/serverFlags.ts`).
- Produces:
  - `type WrappedPayload = { stats: WrappedStats; persona: Persona; slides: SlideId[]; card: ReturnType<typeof cardBlocks>; shareUrl: string; canPreview: boolean }`
  - `getWrapped(): Promise<{ ok: true; data: WrappedPayload } | { ok: false; reason: "unauthenticated" | "closed" | "error" }>` — closed when flag off and not admin. Recompute via `supabase.rpc("wrapped_2026_stats")` when `needsRecompute`; upsert with service client keeping an existing `share_token` (new token = `crypto.randomBytes(32).toString("base64url")`). `shareUrl = "/api/wrapped/card/{token}?v={computedAt epoch}"` (relative).
  - `useWrapped()` — React Query key `["wrapped", 2026]`, `staleTime: 5 * 60_000`, seeds from `readWrappedCache()` after mount (`updatedAt: 0`), writes cache on success.
  - `useWrappedEntryVisible(): boolean` — `useAppFlags().wrapped_open && isInEntryWindow(new Date())`.
  - `readWrappedCache(): WrappedPayload | null`, `writeWrappedCache(p: WrappedPayload): void`, `clearWrappedCache(): void` — key `allocat-wrapped-2026`; called from `clearClientSession` too.
- [ ] **Step 1: Failing test** `cache.test.ts`: write → read round-trips; corrupt JSON → `null`; `clearWrappedCache` → `null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** all files. **Step 4: Run** `npx vitest run lib/wrapped && npx tsc --noEmit` → PASS / no errors.
- [ ] **Step 5: Commit** `feat(wrapped): getWrapped action and useWrapped hook`

### Task 6: Share card image route

**Files:**
- Create: `scripts/wrapped/bake-layers.mjs` (Playwright screenshots of the mockup with text/stickers hidden → PNG layers), `public/wrapped/layers/{paper,envelope-back,envelope-front,card}.png`, `public/wrapped/3d/*.png` (3dicons premium: rupee, dollar, euro, pound, yuan, 3d-coin, star, trophy, clock, tick), `public/wrapped/logo.svg`, `app/api/wrapped/card/[token]/fonts/*.ttf` (static TTFs: Fraunces-Black, Fraunces-SemiBold, ArchivoBlack-Regular, InstrumentSerif-Italic, InterTight-Bold, InterTight-ExtraBold), `app/api/wrapped/card/[token]/route.tsx`, `lib/wrapped/card-token.ts`, `lib/wrapped/card-token.test.ts`, `lib/wrapped/coin.ts`
- Modify: nothing else.

**Interfaces:**
- Produces: `coinFor(currency: string): string` → `/wrapped/3d/{rupee|dollar|euro|pound|yuan|3d-coin}-premium.png` (INR, USD/CAD/AUD/SGD/etc `$`-currencies → dollar, EUR, GBP, CNY/JPY → yuan, else 3d-coin); `resolveCardToken(token: string, now: Date, lookup: (t) => Promise<Row|null>): Promise<Row|null>` — rejects tokens not matching `/^[A-Za-z0-9_-]{43}$/`, returns null when `!isTokenLive(now)` or row missing.
- Route: `GET` → `ImageResponse` 1080×1920, `runtime = "nodejs"`; layout = spec "Share card" 1–7 at ×3 of the mockup; uses `cardBlocks` + stored persona; 404 `new Response(null,{status:404})` on null; `Cache-Control: public, max-age=86400, immutable`; rate limit `rateLimit("wrapped-card:"+ip, 60, 60_000)` → 429.
- [ ] **Step 1: Failing tests** `card-token.test.ts`: bad format → null without calling lookup; Feb 2027 → null; valid → row. `coinFor("INR")` rupee, `"USD"` dollar, `"GBP"` pound, `"XYZ"` 3d-coin.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; bake layers with `node scripts/wrapped/bake-layers.mjs`.
- [ ] **Step 4: Verify**: tests PASS; `npm run dev`, insert a test row via service client, `curl -s -o /tmp/c.png -w "%{http_code} %{content_type}" localhost:3000/api/wrapped/card/<token>` → `200 image/png`; `sips -g pixelWidth -g pixelHeight` → 1080 × 1920; view the PNG and compare to the mockup; unknown token → `404`.
- [ ] **Step 5: Commit** `feat(wrapped): share card PNG route`

### Task 7: `/wrapped` story page

**Files:**
- Create: `app/(app)/wrapped/page.tsx`, `components/wrapped/WrappedStory.tsx` (player: progress bars, tap zones, hold-to-pause, 6 s auto-advance, ✕ → `/dashboard`), `components/wrapped/slides/*.tsx` (one per `SlideId`), `components/wrapped/ui.tsx` (Paper bg, Headline lines, HighlightBar, Bubble, Pill, Sticker, CountUp), `components/wrapped/EnvelopeReveal.tsx` (letter slides out, seal), `components/wrapped/ShareActions.tsx`, `components/wrapped/wrapped.css` (fonts via `next/font/google` in the page; keyframes)
**Interfaces:**
- Consumes: `useWrapped`, `WrappedPayload`, `formatTimeSaved`, `formatPct`, `coinFor`, `track`.
- ShareActions: web → fetch PNG → `navigator.canShare({files})` ? `navigator.share` (`method: "share_sheet"`) : anchor download (`"download"`); native → `Browser.open({ url: absoluteUrl })` (`"browser"`) + hint "Long-press the image to save or share".
- Visual spec: graph-paper collage per mockup `in-app-slides.html` (phone slides only); reveal slide renders the envelope card in DOM using the same `cardBlocks`.
- [ ] **Step 1**: Build components; `npx tsc --noEmit` clean; `npm run lint` clean for new files.
- [ ] **Step 2: Verify in browser** (dev server, admin account, flag off → admin bypass works): all slides render for a data-rich account; fresh account shows intro → reveal; dark-mode OS shows dark text on paper; no sticker over text; offline reload shows cached story; analytics events fire once each.
- [ ] **Step 3: Commit** `feat(wrapped): story page and share actions`

### Task 8: Entry points

**Files:**
- Create: `components/wrapped/WrappedCard.tsx` (dismissible dashboard card, dismiss key `allocat-wrapped-2026-dismissed`)
- Modify: `components/dashboard/DashboardPage.tsx` (render above `<WhatsNewCard />`), `components/profile/ProfilePage.tsx` (row "Your 2026, wrapped" → `/wrapped`, only when `useWrappedEntryVisible()`)
- [ ] **Step 1**: Implement; card hidden outside window/flag; admin sees it when `canPreview` is not needed (entry points follow flag+window only).
- [ ] **Step 2: Verify**: `npx vitest run` full suite PASS; `npx tsc --noEmit` clean; visual check on dashboard with flag toggled.
- [ ] **Step 3: Commit** `feat(wrapped): dashboard card and profile entry`

### Task 9: Docs

**Files:**
- Modify: `CLAUDE.md` (short "AlloCat Wrapped" section: table, function, flag, window, card route, deploy order, migration name)
- [ ] **Step 1**: Write section; include "apply `20261204000000_wrapped_2026.sql` before deploying web".
- [ ] **Step 2: Commit** `docs: Wrapped in CLAUDE.md`
