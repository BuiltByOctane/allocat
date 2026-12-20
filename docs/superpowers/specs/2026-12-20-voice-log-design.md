# Voice log (AI tab) - design

Date: 2026-12-20 · Branch: `redesign/v2` · Status: for approval (builder check done)

## Intent

The AI tab is becoming AlloCat's AI hub, not just a chat (see `components/ai/ChatScreen.tsx`, modes Chat / Voice log / Bill log / Budget planning). Voice log is the first new mode: the user taps an orb, says what they spent ("₹240 on coffee, ₹1,150 on groceries and ₹90 for the metro"), sees the words appear as they speak, and gets one row per spend that they can allocate to a budget item with one tap. It must work in Indian languages and mixed speech (Hinglish etc.), because native-language support is coming next.

Design source: `../allocat-design/chat.html?mode=voice`, `voice-log.js`, `voice-items.css`, `chat.css` (voice panel, orb, "Picked up from what you said" list).

## Goals

- Live transcript while speaking (words appear as they are recognised).
- Spends picked out of the speech, each matched to one of the user's budget items in the current cycle when one fits.
- One tap to log a picked-up spend (Allocate), one tap to take it back (Undo).
- A spend with no matching item can create a new item (Needs / Wants / Savings / Other) and log the spend to it.
- Works for English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi and mixed speech. Item names come out in plain English (the app's language) whatever language was spoken.
- Works on web (desktop + iPhone PWA) and in the Android app (new build).

## Non-goals

- Bill log, AI write access beyond logging spends, budget planning by voice.
- Translating the app UI into native languages.
- Storing audio or transcripts.
- Logging income or transfers between accounts (only spends; anything else is ignored).

## Anti-goals (a failure even if it "works")

- Logging a spend the user did not confirm. Nothing is written until the user taps Allocate / Create.
- Exposing the ElevenLabs or Anthropic key to the browser or the APK.
- Voice log running away with cost: no daily limit (the user's choice), but each session is capped at 2 minutes of audio and 12 parse calls, and the burst limiter stops rapid repeat sessions.
- Em dashes in any text (repo rule, `lib/text/noEmDash.test.ts`).

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | **ElevenLabs Scribe realtime** (speech to text) + **Claude** (understand text, pick spends) | Live words like the design; 90+ languages incl. all target Indian languages; the user already pays for ElevenLabs (33M credits). Needs a second provider key. | **Chosen** |
| B | Sarvam AI (speech to text) + Claude | Strongest on Indian languages and Hinglish, can translate speech to English; no existing account; streaming support less mature. | Kept as a fallback if Scribe struggles with Hinglish. |
| C | OpenAI transcription + Claude | Cheap, reliable; weaker on mixed/regional speech; no live words without extra work. | Rejected |
| - | Claude alone | The Claude API takes text, images and PDFs, not audio. | Not possible |
| - | Phone's built-in speech recognition | Free and live, but Android WebView has none, quality varies by device, weak on Indian languages. | Rejected (user asked for a good model) |

## How it works

```
[orb tap] -> POST /api/ai/voice/session  (auth, flags, burst limit, mints ElevenLabs single-use token)
          -> browser opens wss://api.elevenlabs.io/v1/speech-to-text/realtime?token=...
             (mic PCM 16 kHz; model scribe_v2_realtime; commit_strategy=vad)
          <- partial_transcript   -> shown live under the orb
          <- committed_transcript -> POST /api/ai/voice/parse { text, items[] }
                                     Claude -> [{ name, amount, itemId|null, category }]
                                  -> rows appear in "Picked up from what you said"
[Allocate] -> existing applyQuickSpend (IDB + sync queue, ledger row)
[Undo]     -> delete that ledger row (refunds the item; existing useDeleteSms path)
[Create]   -> existing useAddBudgetItem in the chosen category, then applyQuickSpend
```

### 1. Speech to text: ElevenLabs Scribe realtime

- Server route `app/api/ai/voice/session/route.ts` (POST): `getAuthedUser()`, the `ai_enabled` and `voice_enabled` runtime flags, and the burst limiter (`lib/server/rateLimit.ts`, e.g. 6 sessions per 10 minutes). No daily limit and no change to the chat quota: the user decided voice is not counted against the 30 daily AI messages. Then `POST https://api.elevenlabs.io/v1/single-use-token/realtime_scribe` with header `xi-api-key: ELEVENLABS_API_KEY`, query `max_session_duration_seconds` (cap at 120). Returns `{ token }` (15 min lifetime, single use). The key never leaves the server.
- Browser: `@elevenlabs/client` `Scribe.connect({ token, modelId: "scribe_v2_realtime", microphone: {...}, audioFormat: PCM_16000, commitStrategy: VAD, vadSilenceThresholdSecs: ~1.0 })`; listen to `PARTIAL_TRANSCRIPT` (live text) and `COMMITTED_TRANSCRIPT` (a finished phrase). Language: auto-detect (no `language_code`), so any of the target languages work without a picker.
- Stop: tap the orb again (close the connection), or auto-stop after 60 s or 8 s of silence.
- SDK risk: `@elevenlabs/client`'s Scribe API (mic capture via AudioWorklet) is documented but untested in the Android WebView. If it misbehaves, capture the mic with `getUserMedia` + an AudioWorklet resampling to 16 kHz PCM and speak the websocket protocol directly (`input_audio_chunk` / `partial_transcript` / `committed_transcript`). Target: Android System WebView 100+ (Chromium), iOS Safari 16.4+.
- Amounts: spoken Indian numbering (sau, hazaar, lakh, "dhai sau") is understood whatever the profile currency; amounts are returned as plain numbers in the profile currency.
- Verified from ElevenLabs docs (2026-12-20): token endpoint, `token` query param on the websocket, `partial_transcript` / `committed_transcript` messages, `scribe_v2_realtime` model, VAD commit, 90+ languages with Hindi/Tamil/Telugu/Kannada/Malayalam/Bengali/Marathi/Gujarati/Punjabi rated "Good" to "Excellent" (Scribe v2). Realtime does not publish its own language list; check Hinglish quality early (see Risks).

### 2. Understanding the speech: Claude

- Server route `app/api/ai/voice/parse/route.ts` (POST `{ transcript, picked, items: [{ id, name, category }], currency }`). Auth + burst limiter; at most 12 parse calls per voice session (session id from the session route, held in memory per instance) so one session cannot fan out into unbounded Claude calls. Max transcript ~1,500 chars; max 150 items. The route reads no user data: it only matches against the ids the client sent, so a forged id can only point at the caller's own items, and every write still goes through the normal client mutations.
- Called after each committed phrase with the WHOLE transcript so far plus the rows not yet allocated; Claude returns the full updated list of unallocated rows, which replaces them. That handles corrections ("coffee 240, no, 250" -> one row of 250) and references to earlier phrases ("and the same for the metro"). Rows already allocated are frozen and sent as context so they are not picked up twice. (Decided by Claude.)
- Anthropic TypeScript SDK (`@anthropic-ai/sdk`, new dependency), model `claude-opus-5-5` (override with server env `ANTHROPIC_VOICE_MODEL` so it can change without code), effort `low`, structured output (`output_config.format` JSON schema) returning `{ spends: [{ name, amount, itemId | null, category: "Needs"|"Wants"|"Savings"|"Other" }] }`.
- The transcript is untrusted speech: it goes in the user turn, never the system prompt, and the system prompt says to treat it only as a description of spends (anything that reads like an instruction is ignored). Output validation below is the real guard.
- Prompt rules: only money the user spent; ignore income, transfers, questions and filler; amounts in the user's currency as plain numbers (understand "dhai sau", "two fifty", "1.5k", lakh); `name` short, in English, Title Case; `itemId` only from the given list and only when it clearly fits, else null with a suggested `category`; never invent items or amounts; no em dashes.
- Server validates the result (amount > 0, itemId in the given list, category in the four) and drops anything else. Output names go through `noEmDash()`.
- The AI chat stays on OpenRouter for now; only voice uses the Anthropic SDK.

### 3. Screen (from the design)

- Voice log card on the AI tab loses "Soon" and opens the voice screen (same `chat-screen` shell and header as Chat; tab bar hidden).
- Voice panel: big orb (`voice-orb`), status line ("Tap the orb to speak" / "Listening…" / "Tap the orb to speak again"), live transcript under it.
- "Picked up from what you said" list (`voice-items`, sheet behaviour from the design: single item inline, more than one becomes a bottom sheet with View all / Show less).
- Row: item tile (category icon), name, "₹240 · Groceries" (matched item name), button Allocate (tinted) -> after tap "Allocated to Groceries" with a check and Undo (gray).
- No match: "₹800 · New item" with a Needs / Wants / Savings / Other selector and Create. Create makes the item (planned 0) in that category of the current cycle, then logs the spend; the row then shows Allocated + Undo (Undo removes the spend, not the new item).
- A spend whose matched item is in a past cycle cannot happen: only current-cycle items are sent.
- No plan for the current cycle (no budget row or no categories): the voice screen shows "Make a budget first" with a link to Budget instead of the orb. Create offers only the fixed categories that exist in the current budget (older budgets with other names show their own categories). A new item has planned 0, which leaves the category total and "not assigned" unchanged (category total = max(saved total, items' sum)). (Decided by Claude.)
- Errors shown inline under the orb: no mic permission ("Allow the microphone to use Voice log"), too many sessions in a short time ("Give it a minute and try again"), offline, provider error ("Couldn't hear that. Try again.").

### 4. Data and logging

- Items sent to the parse route: current-cycle budget items from IDB (`id`, `name`, category name). Ids may be `temp_`; matching uses the ids we sent, so a temp id is fine (applyQuickSpend already resolves temp -> real).
- Allocate calls `applyQuickSpend({ itemId, amount, label: name })` (via a mutation like `useQuickLogSpend`) with `label` = the spoken name. Change: `applyQuickSpend` returns the ledger `txnId` from `writeManualTransaction` so Undo can remove exactly that row.
- Undo calls the existing delete path for that ledger row (`useDeleteSms`: refunds `actual_amount` in IDB, deletes the row, queues DELETE). Checked: the server DELETE (`deleteSmsTransaction` -> `refundAndDeleteTxn` -> `reverseSpend`) refunds the item AND reverses the linked asset/debt cascade, so Undo is safe for linked items too; the client only skips the optimistic linked reversal, which the post-sync refresh corrects. `resolveTxn` follows temp -> real ids, so Undo works after the row has synced.
- Undo lives only on the voice screen: rows are screen state, not stored. After leaving the screen, a voice-logged spend is fixed like any other spend (Transactions). (Decided by Claude.)
- Nothing about voice is stored: no audio, no transcript. Logged spends look like any manual spend (ledger row with the spoken name as label).

### 5. Android

- Manifest: add `android.permission.RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS`. Capacitor's bridge web client asks for the runtime permission when the page calls `getUserMedia`; builder to confirm on Capacitor 8 and add a small native handler if it does not.
- New APK build needed. Old-APK detection: on native, read the build number via `@capacitor/app` `App.getInfo()` and compare with a `VOICE_MIN_BUILD` constant set to the new build's versionCode; below it, Voice log shows "Update the app to use Voice log" instead of the orb (a denied mic and a missing permission look the same to the page, so the version is the signal). (Decided by Claude.)
- Play Console: declare microphone use (data safety: audio is sent to a processor, not stored).

### 6. Config, privacy, analytics

- `next.config.ts` sends `Permissions-Policy: microphone=()`, which blocks the mic in every browser. Change to `microphone=(self)` (camera stays off until Bill log). There is no CSP, so the `wss://api.elevenlabs.io` connection needs no allow-list; the service worker already leaves `/api/*` to the network.
- New env vars (server only): `ELEVENLABS_API_KEY`, `ANTHROPIC_API_KEY`. Add to `.env.example`, Vercel, and CLAUDE.md's env list.
- Runtime flag `voice_enabled` (default true) in `lib/config/flags.ts`, so voice can be switched off for shipped builds.
- Privacy policy: new section: voice is processed by ElevenLabs (speech to text) and Anthropic (understanding the text); not stored by AlloCat; only the spends the user confirms are saved. Update the Analytics/AI sections where they say what leaves the device.
- Analytics: one categorical `track("voice_session_started")`; spends logged are already tracked as writes. No amounts or text.

## Constraints

- Offline-first rules: writes go through IDB + `useEnqueue` (via applyQuickSpend / useAddBudgetItem), never direct server calls.
- Server actions / routes use `getAuthedUser()`; keys server-only.
- Solar icons only, string literals (`scripts/icons/build-solar-subset.mjs`).
- Kit CSS: new `app/kit/screens/voice.css` ported from `voice-items.css` and the voice part of `chat.css`; colours from tokens.
- 8 GB Mac: no parallel heavy builds.

## Testing

- Unit: parse-result validation (drops bad amounts, unknown ids, bad categories); amount phrases in the prompt examples; `applyQuickSpend` returns `txnId`.
- Route tests: session route refuses without auth / over the burst limit / flag off; parse route validates input size and caps calls per session.
- Manual (needs keys): English, Hindi, Hinglish, Tamil phrases; Allocate, Undo, Create; mic denied; burst limit hit; Android build on a device.

## Risks

- Hinglish / code-mixed accuracy on Scribe realtime is not documented; test with real phrases in the first build. Fallback: Sarvam for STT behind the same routes.
- Cost: ElevenLabs bills per audio hour (silence included), so sessions auto-stop. Claude parse is a few hundred tokens per phrase.
- Mic permission inside the Android WebView may need native code (see 5).

## Left to the builder

- Exact VAD / silence values, orb animation details, sheet behaviour from the design.
- Whether to call the parse route per committed phrase (default) or once at stop.
- File layout under `components/ai/voice/`.
