# Voice log language picker and sounds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user pick the spoken language for Voice log (sent to Scribe and told to Claude) and play start/stop/error cues.

**Architecture:** A shared language list in `lib/ai/voice/languages.ts` used by client and server. The capture controller takes the language on `start()` and passes it to `connect()`. The parse route validates an optional `language` and adds one line to the user message. Sounds are a tiny Web Audio module triggered from VoiceScreen on status transitions.

**Tech Stack:** Next.js 16, React 19, `@elevenlabs/client` 1.44 (`Scribe.connect({ languageCode })`), Web Audio API, vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-voice-language-and-sounds-design.md`

## Global Constraints

- No em dash (U+2014) anywhere (`lib/text/noEmDash.test.ts`).
- Languages, in order: Auto, English `en`, Hindi `hi`, Tamil `ta`, Telugu `te`, Kannada `kn`, Malayalam `ml`, Bengali `bn`, Marathi `mr`, Gujarati `gu`, Punjabi `pa`.
- Storage key `allocat-voice-lang`; unknown or missing value = Auto.
- Auto sends no `languageCode` and no language line to Claude (today's behaviour).
- Icons via `components/ui/Icon` with Solar string literals only.

## Review Focus

1. A stale or hand-edited localStorage value ("xx", "") must read as Auto, not break the start.
2. The server must ignore a `language` not in the list (no prompt injection through it).
3. Leaving the screen mid-recording must not play the stop chime (dispose is silent).
4. A device that blocks Web Audio (no AudioContext, suspended context) must still record; sounds fail silently.
5. The chip must not change the language of a recording already running (disabled while connecting/listening).

---

### Task 1: Language list, storage, server use

**Files:**
- Create: `lib/ai/voice/languages.ts`, `lib/ai/voice/languages.test.ts`
- Modify: `lib/ai/voice/spends.ts` (`buildUserMessage`), `app/api/ai/voice/parse/route.ts` (`readBody`, call site), `app/api/ai/voice/parse/route.test.ts`

**Interfaces:**
- Produces: `type VoiceLanguageCode = "auto" | "en" | "hi" | "ta" | "te" | "kn" | "ml" | "bn" | "mr" | "gu" | "pa"`; `VOICE_LANGUAGES: { code: VoiceLanguageCode; name: string; native: string }[]`; `toVoiceLanguage(v: unknown): VoiceLanguageCode` (anything unknown -> "auto"); `voiceLanguageName(code): string`.
- Produces: `buildUserMessage(transcript, items, allocated, language?: VoiceLanguageCode)`: when language is set and not "auto", the first line is `The user spoke ${name}.`

- [ ] Test `toVoiceLanguage("ml") === "ml"`, `toVoiceLanguage("xx") === "auto"`, `toVoiceLanguage(undefined) === "auto"`; list has 11 entries, first is auto.
- [ ] Test `buildUserMessage(..., "ml")` starts with `The user spoke Malayalam.`; with "auto" or omitted it does not contain `The user spoke`.
- [ ] Route test: body `language: "ml"` reaches the message; `language: "<x>"` is ignored.
- [ ] Implement; run `pnpm vitest run lib/ai/voice app/api/ai/voice` -> PASS.

### Task 2: Pass the language to Scribe

**Files:**
- Modify: `components/ai/voice/captureController.ts`, `captureController.test.ts`, `useVoiceCapture.ts`
- Create: `components/ai/voice/voiceLanguage.ts` (`readVoiceLanguage(): VoiceLanguageCode`, `saveVoiceLanguage(code)`; localStorage, try/catch, SSR-safe)

**Interfaces:**
- `ScribeLib.connect(token: string, languageCode?: string): ScribeConn`
- `VoiceCaptureController.start(language: VoiceLanguageCode = "auto")` calls `lib.connect(token, language === "auto" ? undefined : language)`.
- `useVoiceCapture` returns `start(language?: VoiceLanguageCode)`; deps `connect` spreads `languageCode` only when defined.

- [ ] Test: `start("ml")` -> fake `connect` received `"ml"`; `start()` -> received `undefined`.
- [ ] Implement; run `pnpm vitest run components/ai/voice` -> PASS.

### Task 3: Chip + sheet, parse request carries language

**Files:**
- Modify: `components/ai/voice/VoiceScreen.tsx` (state from `readVoiceLanguage`, chip under the orb, kit `Sheet` list with check on the chosen row, `saveVoiceLanguage` on pick, pass to `start` and to the parse body as `language`), `app/kit/screens/chat.css` (`.voice-lang-chip`)

- [ ] Chip: `solar:global-linear` icon, `{name}` (Auto shows "Auto detect"), `solar:alt-arrow-down-linear`; `disabled` while status is connecting or listening.
- [ ] Sheet rows: `name` title, `native` subtitle (omit for Auto/English), check icon on the chosen one; tapping closes the sheet.
- [ ] `npx tsc --noEmit`, eslint on the file -> clean.

### Task 4: Sounds

**Files:**
- Create: `components/ai/voice/voiceSounds.ts`, `voiceSounds.test.ts`
- Modify: `VoiceScreen.tsx`

**Interfaces:**
- `unlockVoiceSounds(): void` (create or resume one AudioContext; call inside the orb tap), `playVoiceCue(kind: "start" | "stop" | "error"): void` (no-op without AudioContext; never throws).
- `cueForTransition(prev: CaptureStatus, next: CaptureStatus): "start" | "stop" | "error" | null`: connecting->listening = start; listening->stopped = stop; any->error = error; else null.

- [ ] Test `cueForTransition` for those cases plus `connecting->stopped` = null and `idle->connecting` = null.
- [ ] VoiceScreen: ref of the previous status; on change play the cue and a haptic (`light` for start/stop, `error` for error). Tones: start 660 then 880 Hz, stop 880 then 660 Hz, error 220 Hz; ~80 ms each, gain about 0.08, quick fade.
- [ ] Run `pnpm vitest run components/ai/voice lib/text` -> PASS.

### Task 5: Verify and commit

- [ ] On the phone (dev build): pick Malayalam, speak; transcript in Malayalam script; spends appear. Hear start and stop chimes. Picker disabled while listening.
- [ ] Update `CLAUDE.md` Voice log paragraph (language picker, cues).
- [ ] Commit only the files above.
