# AI Premium Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every AI feature is Premium: admin grants Premium per account, free accounts get one small try per feature, every AI route checks on the server, AI cost is logged per account, and the weekly insight and overspend texts move from OpenRouter to Claude.

**Architecture:** Two RLS tables (`ai_entitlements`, `ai_trials`) plus a cost log (`ai_cost_log`) written only by the service role through locked-down RPCs. `lib/server/aiAccess.ts` exposes `requireAi(feature)` used by every AI route; Bill log trial reads are tied to a server-signed document token. The client reads `/api/ai/access` to lock cards and show the Premium sheet.

**Tech Stack:** Supabase (SQL migration, RLS, security-definer RPCs), Next.js 16 route handlers and server actions, `@anthropic-ai/sdk`, React 19, TanStack Query, vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md` (Part 1). Roadmap: `docs/superpowers/specs/2026-12-21-ai-native-roadmap.md`.

## Global Constraints

- **Precondition:** the working tree has uncommitted AI hub work by the user (`components/ai/ChatChrome.tsx`, `ChatScreen.tsx`, `SuggestedPrompts.tsx`, `bill/BillScreen.tsx`, `voice/VoiceScreen.tsx`, `app/kit/screens/chat.css`, `bill.css`, auth files). Before Task 4, ask the user to commit or stash it; never commit or overwrite it as part of this plan.
- No em dash (U+2014) anywhere (`lib/text/noEmDash.test.ts`); model text through `noEmDash()`.
- Feature keys: `"chat" | "voice" | "bill"`. Trial limits: `chat: 5`, `voice: 1`, `bill: 1`.
- Bill document token: HMAC like Voice log session ids (`VOICE_SESSION_SECRET` or service-role key), TTL 15 minutes, max 8 reads.
- Refused access: HTTP `402 { error: "premium_required", feature }`.
- No daily cap: drop the `daily_ai_messages` check from chat (keep calling `increment_ai_usage` as a counter only).
- Claude for insight and overspend text: `claude-opus-5-5`, `output_config.effort: "low"`, structured output, Premium only, null on any failure.
- Admin: `requireAdmin()` at the top of every new page section, action and handler; no React Query or Dexie in `/admin`.
- Writes to the new tables only through the service client inside RPCs or admin actions.
- pnpm; one heavy command at a time (8 GB Mac).

## Review Focus

1. A message stopped by the off-topic or prompt-extraction guard must not use up a free try. Test in Task 3 (`requireAi` is called after the guards; guard-stopped request leaves the trial count unchanged).
2. Two requests racing for the last free try: exactly one wins. Test in Task 1 (`trialDecision` mirrors the RPC; the RPC uses a single `update ... where used < limit returning`).
3. A Bill log document token reused after 15 minutes or past 8 reads: refused with 402. Test in Task 2.
4. Admin toggles Premium for an account that has no entitlement row yet: upserts. Test in Task 5.
5. Premium revoked while a Voice log recording is open: the minted session keeps working until it expires (no mid-recording failure). Test in Task 3 (voice parse accepts a valid session regardless of current Premium).

---

### Task 1: Migration and trial rules

**Files:**
- Create: `supabase/migrations/20261221000000_ai_premium.sql`
- Create: `lib/ai/access.ts`, `lib/ai/access.test.ts`
- Modify: `lib/types/database.ts` (add the three tables and two functions in the existing generated style)

**Interfaces:**
- Produces:
  ```ts
  export type AiFeature = "chat" | "voice" | "bill";
  export const AI_TRIAL_LIMITS: Record<AiFeature, number>; // { chat: 5, voice: 1, bill: 1 }
  export interface TrialRow { used: number; ref: string | null }
  /** Pure mirror of take_ai_trial. */
  export function trialDecision(row: TrialRow | null, limit: number, ref: string | null): { allowed: boolean; next: TrialRow };
  export interface AiAccess { premium: boolean; trials: Record<AiFeature, { used: number; limit: number }> }
  ```
- SQL: tables `ai_entitlements`, `ai_trials`, `ai_cost_log` exactly as the spec's Part 1 Data section; RPCs `take_ai_trial(p_user uuid, p_feature text, p_limit int, p_ref text) returns boolean` and `record_ai_cost(p_user uuid, p_feature text, p_model text, p_input bigint, p_output bigint, p_cache_read bigint, p_cache_write bigint, p_audio_seconds int) returns void`, both `security definer`, `set search_path = public`, EXECUTE revoked from `public, anon, authenticated`.

- [ ] **Step 1: Failing tests** for `trialDecision`: no row and limit 5 → allowed, `next.used === 1`; `used: 5` limit 5 → not allowed; same non-null `ref` as stored → allowed without counting (`next.used` unchanged); different ref with `used < limit` → allowed, counts, stores the new ref; `ref` null never matches.
- [ ] **Step 2:** `pnpm vitest run lib/ai/access.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `lib/ai/access.ts`; write the migration. `take_ai_trial`: `insert ... on conflict do nothing`, then `if exists(... ref = p_ref and p_ref is not null) return true`, then `update ai_trials set used = used + 1, ref = p_ref, first_used_at = coalesce(first_used_at, now()) where user_id = p_user and feature = p_feature and used < p_limit returning true` (one statement decides, so a race cannot over-count). Policies: `ai_entitlements` and `ai_trials` select own row (`auth.uid() = user_id`); `ai_cost_log` none.
- [ ] **Step 4:** Tests PASS; read the SQL once more against the spec (column names, checks, revokes).
- [ ] **Step 5:** Commit `feat(ai): premium entitlements, trials and cost log`.

### Task 2: Server access module and document tokens

**Files:**
- Create: `lib/server/aiAccess.ts`, `lib/server/aiAccess.test.ts`
- Create: `lib/server/billDocs.ts`, `lib/server/billDocs.test.ts`
- Modify: `lib/server/voiceSessions.ts` (export its HMAC sign/verify helpers for reuse; no behaviour change)

**Interfaces:**
- Consumes: Task 1 types.
- Produces:
  ```ts
  // aiAccess.ts (server-only)
  export async function getAiAccess(userId: string): Promise<AiAccess>;
  export async function requireAi(feature: AiFeature, opts?: { ref?: string }):
    Promise<{ ok: true; premium: boolean; userId: string } | { ok: false; response: Response }>;
  export function premiumRequired(feature: AiFeature): Response; // 402 JSON
  export async function recordAiCost(userId: string, feature: AiFeature, model: string,
    usage: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } | null,
    audioSeconds?: number): Promise<void>; // fire and forget, never throws
  // billDocs.ts (server-only)
  export function openBillDoc(userId: string): string;           // signed token
  export function takeBillDocRead(token: string, userId: string): boolean; // verifies, 15 min TTL, max 8 reads (per instance counter, like voice parses)
  ```

- [ ] **Step 1: Failing tests.** `aiAccess`: (mock `@/lib/supabase/server`, `@/lib/supabase/service`) no user → 401; Premium row → ok without calling the RPC; not Premium and RPC true → ok; RPC false → 402 body `{ error: "premium_required", feature: "chat" }`; RPC error → 402 (fail closed, my call: a paid feature must not fail open); `recordAiCost` swallows RPC errors. `billDocs`: fresh token reads 8 times then refuses; another user's token refused; token older than 15 minutes refused (fake timers); tampered token refused.
- [ ] **Step 2:** `pnpm vitest run lib/server/aiAccess.test.ts lib/server/billDocs.test.ts` → FAIL.
- [ ] **Step 3:** Implement. `getAiAccess` reads with the user-scoped client; `requireAi` calls `take_ai_trial` through `createServiceClient()` with `AI_TRIAL_LIMITS[feature]`.
- [ ] **Step 4:** Tests PASS. Commit `feat(ai): server access check and bill document tokens`.

### Task 3: Gate every AI route; insight and overspend on Claude

**Files:**
- Modify: `app/api/ai/chat/route.ts` (after the guards: `requireAi("chat")`; remove the `daily_ai_messages` check, keep `increment_ai_usage` as a counter)
- Modify: `app/api/ai/voice/session/route.ts` (`requireAi("voice", { ref: sessionId })` with the newly minted id; record ElevenLabs seconds later is out of scope: record `audio_seconds` as the session's max seconds when minted)
- Modify: `app/api/ai/voice/parse/route.ts` (no new check: a valid signed session is enough; record cost)
- Modify: `app/api/ai/bill/parse/route.ts` (body gains `docToken?: string`; Premium passes; else valid `takeBillDocRead` passes; else `requireAi("bill")` then return a new `docToken` in the response; record cost)
- Modify: `lib/actions/insights.ts`, `lib/actions/notify-messages.ts` (Claude instead of OpenRouter; Premium only via `getAiAccess`)
- Create: `lib/server/claude.ts` (`export function claude(): Anthropic` singleton and `export const AI_MODELS = { chat, voice, bill, notify }` from env with `claude-opus-5-5` defaults)
- Tests: the four route test files (existing ones extended), `lib/actions/notify-messages.test.ts` (existing), new `lib/actions/insights.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces: bill parse response `{ parse, docToken?: string }`; voice session response unchanged.

- [ ] **Step 1: Failing tests.** Chat: off-topic message returns the refusal without calling `requireAi` (Review Focus 1); non-Premium with no tries → 402; no 429 for "daily_limit" any more. Voice session: 402 when refused; Premium skips the trial. Voice parse: valid session passes even if `getAiAccess` now says not Premium (Review Focus 5). Bill parse: Premium → no token needed; trial → response has `docToken`; second chunk with that token → 200 without calling `requireAi`; reused token after 8 reads → 402. Insight / overspend: not Premium → null and no Claude call; Premium → Claude called with effort low and structured output; Claude error → null.
- [ ] **Step 2:** Run the six test files → FAIL.
- [ ] **Step 3:** Implement. Keep the insight and overspend prompts and parsers; ask for JSON with `output_config.format` matching what the parsers read.
- [ ] **Step 4:** Tests PASS; `npx tsc --noEmit` clean. Commit `feat(ai): gate every AI route; insight and overspend on Claude`.

### Task 4: Access API, locked cards, Premium sheet

**Precondition:** the user's uncommitted AI hub work is committed (Global Constraints).

**Files:**
- Create: `app/api/ai/access/route.ts` (GET → `getAiAccess`, 401 without a user)
- Create: `components/ai/premium/useAiAccess.ts`, `components/ai/premium/PremiumSheet.tsx`, `components/ai/premium/lockState.ts`, `lockState.test.ts`
- Modify: `components/ai/ChatChrome.tsx` (`PromptCardItem` gains `lock?: { label: string; used: boolean }`), `components/ai/ChatScreen.tsx`, `voice/VoiceScreen.tsx`, `bill/BillScreen.tsx` (402 → Premium sheet; Bill sends and keeps `docToken` per document), `components/ai/useChat.ts` (402 → Premium sheet)
- Modify: `app/kit/screens/chat.css` (lock badge), `lib/analytics/client.ts` (`ai_locked_tapped`, `ai_trial_used`, `premium_requested`)

**Interfaces:**
- Produces:
  ```ts
  export const AI_ACCESS_KEY = ["ai-access"] as const;
  export function useAiAccess(): UseQueryResult<AiAccess>;
  export function lockState(access: AiAccess | undefined, feature: AiFeature): { locked: boolean; label: string | null; used: boolean };
  ```

- [ ] **Step 1: Failing tests** for `lockState`: Premium → `{ locked: false, label: null }`; chat 0 of 5 used → label `"5 free messages"`; chat 3 of 5 → `"2 free messages"`; voice 0 of 1 → `"1 free try"`; any feature fully used → `{ locked: true, used: true, label: "Used · Upgrade" }`; access undefined (loading) → not locked, no label.
- [ ] **Step 2:** Run → FAIL. Implement `lockState`, run → PASS.
- [ ] **Step 3:** Build the route, hook, card badges and the sheet. Sheet copy: title "AlloCat Premium"; list Planner chat, Voice log, Bill and statement log, "More coming"; text "Premium is invite-only while we test it."; one primary button "Request access" (calls `submitFeedback({ kind: "feature", message: "Premium access request" })`, then shows "Requested"; remember per account in `localStorage`). Tapping a card with a try left opens the mode and tracks `ai_trial_used` on first use; with none left opens the sheet and tracks `ai_locked_tapped`. Invalidate `AI_ACCESS_KEY` after any AI request and on any 402.
- [ ] **Step 4:** `pnpm vitest run components/ai lib/ai`, then `npx tsc --noEmit`, then `npx eslint components/ai app/api/ai` → clean. Browser check (signed in): free account sees badges; trial use flips to "Used · Upgrade"; sheet opens.
- [ ] **Step 5:** Commit `feat(ai): locked cards, free tries and Premium sheet`.

### Task 5: Admin Premium switch and cost view

**Files:**
- Create: `lib/admin/aiPrices.ts`, `lib/admin/aiPrices.test.ts`
- Modify: `lib/admin/actions.ts` (`setAiPremium`, `resetAiTrials`), `lib/admin/queries.ts` (`getUserAi(userId)`, `getAiSummary()`), `app/admin/users/[id]/page.tsx` (AI Premium section), admin overview page (Premium count, 30-day AI cost; hide "capped today")
- Test: `lib/admin/actions.test.ts` if present, else `lib/admin/aiActions.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function estimateCostUsd(row: { model: string; input_tokens: number; output_tokens: number; cache_read_tokens: number; cache_write_tokens: number; audio_seconds: number }): number | null; // null for unknown models
  export async function setAiPremium(userId: string, premium: boolean, note?: string): Promise<Result>;
  export async function resetAiTrials(userId: string): Promise<Result>;
  ```
- Prices (per million tokens, from the Claude price table): `claude-opus-5-5` in 4 / out 20 / cache read 0.2 / cache write 5 (1.25x input); `claude-sonnet-5-5` 2 / 10 / 0.1 / 2.5; `claude-haiku-5-5` 0.1 / 0.5 / 0.01 / 0.125. ElevenLabs: a constant `ELEVENLABS_USD_PER_MINUTE` (set from the user's plan; default 0, shown as "not priced").

- [ ] **Step 1: Failing tests:** `estimateCostUsd` for 1M input + 1M output on opus 5.5 = 24; unknown model → null; `setAiPremium` without admin → throws `notFound`; upserts when no row exists (Review Focus 4) with `granted_by` = admin email and `source: "admin"`; `resetAiTrials` deletes the user's trial rows.
- [ ] **Step 2:** Run → FAIL. Implement → PASS.
- [ ] **Step 3:** UI: user detail section "AI Premium" (switch via a form posting to the action, note field, trials used per feature with "Reset tries", last 30 days table: day, feature, requests, tokens, est. cost); overview tiles.
- [ ] **Step 4:** `npx tsc --noEmit` clean. Commit `feat(admin): AI Premium switch and cost view`.

### Task 6: Docs, privacy, full check

**Files:**
- Modify: `CLAUDE.md` (Monetization section: AI is Premium, admin-granted, free tries, billing later; Routing: chat no longer has a daily cap; env: `ANTHROPIC_API_KEY` covers all AI)
- Modify: `app/legal/privacy-policy/page.tsx` (bump `UPDATED`; Premium and trial records; cost counts kept without content)
- Modify: `components/admin/ConfigForm.tsx` (hint: `daily_ai_messages` unused)

- [ ] **Step 1:** Write the changes.
- [ ] **Step 2:** `pnpm vitest run` (full) → all pass incl. `noEmDash`; `npx tsc --noEmit`; `npx eslint` on changed directories.
- [ ] **Step 3:** Commit `docs(ai): premium gate`.
