# AlloCat Wrapped 2026 — design

Status: approved in brainstorming 2026-12-04. Work happens on `main` (owner's call, no feature branch).

## Why

Year-end recap that shows each user **how AlloCat helped them** in 2026, ending in a **shareable story image** (Instagram/WhatsApp story, 9:16). Two jobs:

1. Retention / delight — proof the app earned its place (months on plan, debt cleared, time saved).
2. Growth — a branded, good-looking post people actually want to share.

## Goals

- In-app story: full-screen tap-through slides of the user's 2026, one insight per slide.
- Final slide reveals the share card (envelope + letter) with **Share** / **Save image**.
- Share card carries **no money amounts** — percentages, counts and a persona title only.
- The single most important number on the card after the persona is **time saved by auto-logging**.
- Works for every currency the app supports (coin sticker matches the user's currency).
- Works on web, installed PWA, and the **current** Android APK (no native update required).

## Non-goals

- No AI anywhere in Wrapped (the AI sentence idea was dropped for a rule-based persona).
- No per-user custom 3D renders; no Blender/Higgsfield generation.
- Not a recurring feature yet — hard-coded to the year 2026. Generalise later if it lands well.
- No changes to the offline-first sync engine; Wrapped is read-only, server-computed.
- No user's name on the share card (greeting is "dear you,").

## Anti-goals (would be a failure even if it works)

- Any rupee/dollar amount, merchant, or category name on the share image.
- Text covered by floating objects, or unreadable text (white-on-light, dark-mode leakage).
- A user with little data seeing empty, zero or embarrassing slides.
- A share flow that silently does nothing on Android.

## Constraints found in the codebase

- **IDB is incomplete for a year.** `lib/db/hydrate.ts` `TABLE_SPECS` truncates first pulls: `sms_transactions` 200, `activity_logs` 200, `net_worth_snapshots` 24, `asset_value_history` 500. Year totals must be computed **server-side**.
- **Budget cycles, not months.** `budgets.period_start/period_end` hold the cycle; `lib/budget/period.ts` is the period source of truth. "Months on plan" means **cycles** whose `period_start` falls in 2026. Never `getMonth()+1`.
- **Goals live in `assets`** (`is_goal`, `achieved_at`), not a `goals` table.
- **Debts** have `principal`, `total_repayable`, `total_paid`, `is_closed`.
- **Android WebView cannot download blobs or share files** (Capacitor 8, no `DownloadListener`, no share/filesystem plugins). `@capacitor/browser` **is** installed in shipped APKs.
- `/api/*` is excluded from the auth middleware (`proxy.ts` matcher) — a public image route is fine there.
- New `(app)` route must be added to `PROTECTED_PREFIXES` (`lib/supabase/middleware.ts`) or `middleware.test.ts` fails.
- `motion` (v12) is already a dependency. `next/og` ships with Next 16 (no new dependency).
- Analytics: categorical props only (`lib/analytics/sanitize.ts`); new events go in the `AnalyticsEvent` union.
- Runtime flags live in `lib/config/flags.ts` / `app_config.flags`.

## Approaches considered

**Where the year numbers come from**
- **A. Postgres function + cached snapshot row (picked).** One `security invoker` SQL function aggregates the caller's 2026; a server action stores the result in `wrapped_2026`. Matches the admin-portal pattern (supabase-js has no GROUP BY). Full data, one round trip.
- B. Compute from IDB on the client. Rejected: truncated tables make SMS count, net-worth start and activity wrong.
- C. Nightly cron precomputing every user. Rejected: wasted work for users who never open it.

**How the share image is produced**
- **A. Server-rendered PNG via `next/og` `ImageResponse` (picked).** Paper texture + envelope baked to PNG layers once, text composited per user. One renderer for web and Android, and Android gets a plain URL it can open in Chrome.
- B. Client-side DOM capture (html-to-image). Rejected: new dependency, flaky with fonts/filters in WebView, and Android still can't save the result.
- C. Headless Chrome on the server. Rejected: heavy, slow cold starts.

**In-app slides:** a `/wrapped` page with CSS + `motion` animations, graph-paper collage style. Only sensible option; no alternative was pursued.

## Visual design

Reference mockups (open in a browser, they animate): `docs/superpowers/specs/2026-12-04-allocat-wrapped-mockups/`
- `share-card.html` — **final share card** (envelope, persona switcher, ₹/$/€ coin switch).
- `in-app-slides.html` — **use only the two phone slides** (Intro, Insight template). The envelope on the left of that file is an outdated draft; ignore it.

### Type system (all Google Fonts, OFL)
- Heavy serif: **Fraunces** 900 (opsz 144, tracking ≈ -0.055em, line-height ≈ .8) and 600 for softer lines.
- Chunky sans word: **Archivo Black** (tracking ≈ -0.055em).
- Speech-bubble tags: **Instrument Serif** (+ italic for "dear you,").
- UI / pills / small text: **Inter Tight** 600–800.

### In-app slides (graph-paper collage)
- Background `#fbfbfa` with a 12px `#e8e8e8` grid. Story progress bars on top, AlloCat horizontal logo top-left, close ✕ top-right.
- Big stacked headline mixing Fraunces 900 and one Archivo Black word on a pink highlight bar (`#f8c3d3`) that wipes in.
- Speech-bubble tags (green `#b9df7e`, cream `#fffdf5`, yellow) with dashed inner border; dot pills (pink dot).
- 3D stickers: **3dicons.co "premium" style (CC0)** — coin for the user's currency, star, money bag, wallet, target, calendar, tick, trophy, clock, chart, flash, rocket. Download from `https://3dicons.sgp1.cdn.digitaloceanspaces.com/v1/dynamic/premium/<name>-dynamic-premium.png`.
- Motion: lines rise in staggered (iOS spring `cubic-bezier(.22,1,.36,1)`), highlight bar wipes, number counts up, stickers pop then float/twinkle. Respect `prefers-reduced-motion` (no float loops, instant entrances).
- Tap right = next, tap left = back, press-and-hold = pause, ✕ = exit. Each slide auto-advances after ~6s.

### Share card (paper envelope) — 1080×1920
Layout top→bottom (mockup is 360×640, i.e. ×3):
1. Tags: "my 2026, wrapped" (cream, tilted) and "you've got mail!" (pill).
2. Sage kraft paper background `#a8b867` with fold creases, grain and specks.
3. Deep-red felt envelope (`#7e1b1f`–`#9e2529`) with a white cut-out edge, open flap peeking above the letter, a second envelope tilted behind.
4. Letter card (`#ede7e1`, white edge) sticking out: AlloCat logo, dotted rule, *dear you,*, "in 2026 you were", **persona title** (Fraunces 600 first line + Archivo Black second line on a lime `#c6ee4d` highlight), one small proof line from data.
5. On the envelope: postage stamp **83% months on plan**, postmark **38% debt cleared**, address label **+21% net worth** (only those the user has data for; layout re-centres for 1–3 items).
6. Time-saved card (second hero): 3D clock, **"≈6 hrs"** in Archivo Black ~50px on a lime highlight, "saved by AlloCat auto-logging your spends". **When `sms_logged = 0` (owner's call):** same block, same position, shows **"312 spends"** + "tracked with AlloCat this year" (no ≈, it's an exact count), with a 3D tick/target sticker instead of the clock. If `spends_tracked` is also 0 the block is hidden and the envelope stats re-centre.
7. Footer: AlloCat logo · allocat.xyz. Corner stickers: currency coin, trophy, stars — **margins only, never over text**.

All card text is near-black (`#141210`) on light paper. Never inherit theme colours.

### Approximate values
Any estimated number is prefixed with **≈**. Today only time saved is an estimate; percentages are exact from data.

## Data

### Stats (computed for 2026, user = `auth.uid()`)
| Key | Definition |
|---|---|
| `cycles_total` | budget cycles with `period_start` in 2026 that have **ended** (`period_end` < compute date), have planned total > 0, and have **at least one tracked spend** (some `actual_amount` > 0) |
| `cycles_on_plan` | of those, cycles where Σ`actual_amount` ≤ Σ`planned_amount` over **spend items only** — items with `link_type` in (`asset`,`debt`) are excluded (saving or repaying more than planned is not overspending) |
| `best_run` | longest consecutive on-plan streak (start/end labels for the slide) |
| `planned_total`, `category_count`, `top_categories[3]` | in-app only (amounts allowed in-app) |
| `sms_logged` | `sms_transactions` with `source = 'sms'`, `created_at` in 2026 and `status` not in (`ignored`,`duplicate`) — includes `pending` rows and iPhone Shortcut rows; **excludes manual entries** (`source = 'manual'`, migration `20260621000000`) |
| `spends_tracked` | all `sms_transactions` (`sms` + `manual`) in 2026 with `status` not in (`ignored`,`duplicate`) — the fallback hero when `sms_logged = 0` |
| `minutes_saved` | `sms_logged × 1.75` (≈105 s per manual entry). Displayed as hours when ≥ 60 min, else minutes, always with ≈ |
| `debt_cleared_pct` | **2026 progress only** (owner's call). Numerator: Σ `amount` from `activity_logs` rows with `action_type = 'debt_payment_made'` in 2026 (metadata `{debtId, amount, totalPaid}`), for debts of type `internal`/`external`. Denominator: what was owed when tracking started, per debt = `total_repayable` (fallback `principal`) − amount already paid before the first in-app payment (first payment's `totalPaid − amount`; for debts with no payments, current `total_paid`). Excludes `lent`. Null if denominator is 0 or no debts. Builder: verify `activity_logs` is complete for this (not truncated server-side) |
| `goals_reached` | assets with `is_goal` and `achieved_at` in 2026 |
| `net_worth_change_pct` | baseline = first `net_worth_snapshots` row on/after `max(2026-01-01, joined_at + 30 days)` (skips the account-setup ramp); compared with the last 2026 snapshot. Null if span < 60 days, < 2 snapshots, or baseline ≤ 0 |
| `joined_at` | `profiles.created_at` |
| `currency` | `profiles.currency` (for the coin sticker) |

### Persona (rule-based, `lib/wrapped/persona.ts`, pure + unit-tested)
Score each data persona as metric ÷ threshold; pick the highest score ≥ 1. Ties → table order. **Data personas always win.** If none qualifies: joined < 60 days ago → *fresh start*; otherwise → *work in progress*.

| Persona | Lines | Threshold | Proof line |
|---|---|---|---|
| steady planner | "the steady" / "planner." | `cycles_on_plan ≥ 8` | "on plan {n} of {total} months" |
| debt slayer | "the" / "debt slayer." | `debt_cleared_pct ≥ 25` | "cleared {p}% of your debt" |
| autopilot | "the" / "autopilot." | `sms_logged ≥ 100` | "{n} spends logged for you" |
| goal getter | "the" / "goal getter." | `goals_reached ≥ 1` | "{n} goal(s) reached" |
| climber | "the" / "climber." | `net_worth_change_pct ≥ 10` | "net worth up {p}%" |
| fresh start | "the" / "fresh start." | fallback, joined < 60 days ago | "first {n} weeks with AlloCat" |
| work in progress | "the work" / "in progress." | fallback, joined ≥ 60 days ago | "{n} spends tracked this year" |

Second line ≤ 12 characters; font steps down (44px → 34px at mockup scale) above 9 characters.

### Storage
Migration `supabase/migrations/2026120xxxxxxx_wrapped_2026.sql`:
- Function `wrapped_2026_stats()` — `security invoker`, `stable`, returns jsonb for `auth.uid()`; grant execute to `authenticated`.
- Table `wrapped_2026` (`user_id` pk → auth.users on delete cascade, `stats` jsonb, `persona` text, `share_token` text unique — 32 random bytes base64url, `computed_at` timestamptz). RLS on; select-own policy only; writes via service role in the server action.
- Recompute on open if `computed_at` is before today (UTC) and today ≤ 2026-12-31; frozen from 2027-01-01.

## Flow

1. **Gating (builder-check call):** entry points show only when `wrapped_open` flag is on **and** today is inside Dec 4 2026 → Jan 15 2027 (moved from Dec 15 by the owner on 2026-12-04). `/wrapped` and `getWrapped()` need only the flag; the card route needs only a valid unexpired token. **Admins bypass both** (email in `ADMIN_EMAILS`, checked server-side in `getWrapped()` and exposed to the client as `canPreview`) so QA works on prod before launch with the flag off. Add `wrapped_open` to `DEFAULT_FLAGS` (false) and the `/admin/config` page. **Entry points**: dashboard card "Your 2026, wrapped" (dismissible), Profile row. Owner sends one push from `/admin/broadcast` at launch; What's new entry once live (per CLAUDE.md rule).
2. `/wrapped` (add to `PROTECTED_PREFIXES`): server action `getWrapped()` → returns stats, persona, share URL. Cached in React Query + `localStorage` (same pattern as `useWhatsNew`) so a reopen works offline. Needs network the first time; show a friendly offline state otherwise.
3. Slides (each skipped when its stat is null/zero):
   1. Intro — "your 2026 money, wrapped."
   2. Planned & tracked — planned total across N categories (in-app amounts OK).
   3. Top 3 categories.
   4. Months on plan — count-up, 12 cycle bars, best-run bubble.
   5. Auto-logged — count + ≈ time saved.
   6. Debt cleared %.
   7. Goals reached.
   8. Net worth % change.
   9. Reveal — envelope opens, letter slides out with persona; Share / Save image buttons.
   New users (fresh start) see Intro → whatever has data → Reveal.
4. **Share card PNG**: `app/api/wrapped/card/[token]/route.tsx` (`ImageResponse`, 1080×1920). Looks up `wrapped_2026` by token with the service client; 404 for unknown tokens and after 2027-01-31. `Cache-Control: public, max-age=86400`, cache-busted with `?v=<computed_at epoch>`. Per-instance rate limit via `lib/server/rateLimit.ts`.
   - Assets: baked PNG layers (paper texture, envelope back, envelope front pocket, second envelope) exported once from the mockup at 1080×1920 and committed under `public/wrapped/`; 3dicons PNGs under `public/wrapped/3d/`; logo SVG from `allocat-marketing/logo/svg/allocat-logo-horizontal.svg`; static TTFs for the four fonts under `app/api/wrapped/card/fonts/` (Satori needs static, not variable, fonts).
5. **Share / save**:
   - Web/PWA: fetch PNG → `navigator.share({ files })` when `canShare`; else download link.
   - Android native (`Capacitor.isNativePlatform()`): **Save image** opens the PNG URL with `@capacitor/browser`; hint text "long-press the image to save or share". Optional later: `@capacitor/share` + `@capacitor/filesystem` in the next APK for one-tap sharing, keeping the browser flow as fallback.
6. **Analytics** (categorical only): `wrapped_opened`, `wrapped_completed`, `wrapped_shared` with prop `method: "share_sheet" | "download" | "browser"`, `persona` (one of the six ids).

## Privacy

- Card: persona, percentages, ≈time — no amounts, names, merchants or categories.
- Token URL is unguessable and expires 2027-01-31; content is already non-sensitive.
- In-app slides may show amounts (the user's own screen).

## Decided by the owner

- Share card = paper envelope with letter; in-app = graph-paper collage.
- Letter headline = rule-based persona from data, not AI.
- Time saved is highlighted as the second hero; ≈ on estimates. Zero auto-logged → show "spends tracked" in the same block.
- Debt cleared = 2026 progress only.
- Percentages only on the card.
- Android: save via Chrome on current APK.
- 3D: free 3dicons premium set; logos from `allocat-marketing/logo`.
- Build on `main`.

## Calls made after the builder check (owner may override)

- Auto-logged = `source = 'sms'` only; `pending` rows count.
- On plan = finished cycles with at least one tracked spend, spend items only.
- Net-worth baseline skips the first 30 days after joining; needs ≥ 60 days span.
- Data personas beat fresh start; long-tenure low-data users get *work in progress*.
- Gating + admin bypass as above.

## Left to the builder

- Exact slide copy beyond what's above, and per-slide sticker choice.
- Component breakdown and file layout under `components/wrapped/`, `lib/wrapped/`.
- How the baked texture/envelope PNGs are exported (Playwright screenshot of the mockup with text hidden is fine).
- Dashboard card visuals (reuse the collage tokens).
- Reduced-motion details.

## Testing

- Unit (vitest): persona selection (each threshold, ties, fallback, new user), stat formatting (≈ minutes/hours, % rounding, null handling), slide-skip logic.
- Middleware test passes with `/wrapped` in `PROTECTED_PREFIXES`.
- Manual: run the SQL function against a seeded account; open `/wrapped` web + Android; verify PNG renders for 1-, 2-, 3-stat cases and every persona; dark-mode device check.

## Deploy order

1. Migration `…_wrapped_2026.sql` on Supabase.
2. Web build with `wrapped_open` flag **off**.
3. QA on prod as an admin (bypass, flag still off), then switch `wrapped_open` on (window opens Dec 4).
4. What's new entry after it's live; owner sends the push.
