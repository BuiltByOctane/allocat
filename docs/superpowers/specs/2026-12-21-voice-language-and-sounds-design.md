# Voice log: language picker and sounds (short design)

Approved 2026-12-21.

## Why

Voice log streams speech to ElevenLabs Scribe with no language set, so every
recording is auto-detected. Malayalam is sometimes heard as Hindi, which
garbles the transcript and the spends. Letting the user say which language
they speak fixes the transcript and tells Claude what it is reading. Separately,
there is no cue for "it is listening now" or "it stopped", so the user does
not know when to speak.

## Goals

- A language picker on the Voice log screen: Auto (today's behaviour) plus
  English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi,
  Gujarati, Punjabi. Shown with native names.
- The choice is saved on the device and reused for later recordings.
- The chosen code goes to Scribe (`languageCode`); Auto sends none.
- The parse request carries the language; Claude is told "The user spoke X".
  Item names still come back in English.
- Sounds: a short rising chime when the stream is live, a falling chime when
  it stops, a low tone on an error, each with a light vibration.

## Non-goals

- No account-level language setting, no app UI translation.
- No sound files: tones are synthesized with the Web Audio API.
- No mute switch (media volume controls it).

## Approaches

1. Picker chip on the voice screen, device-saved (picked). Closest to the
   moment of speaking, no schema change.
2. A Profile preference synced to the account. Rejected: a server field for a
   per-phone habit, and the user would have to leave the screen to change it.
3. Auto-detect then confirm. Rejected: Scribe's detection is what is wrong.

Sounds: synthesized tones (picked) vs reusing `public/sounds/*.wav`
(notification sounds, would read as alerts) vs new audio files (asset and
licence work for two blips).

## Decisions

- Chip under the orb: globe icon + language name + chevron, opens a kit
  `Sheet` with the 11 options. Disabled while connecting or listening.
- Storage: `localStorage` key `allocat-voice-lang`; unknown values fall back
  to Auto.
- The start chime plays on Scribe's `SESSION_STARTED` (the "speak now"
  moment), not on the tap. The AudioContext is created/resumed inside the tap
  so Android WebView allows playback.
- Stop chime on listening -> stopped (tap, silence, 60 s cap). Error tone on
  any -> error. Leaving the screen plays nothing.
- Server validates `language` against the same list; anything else is ignored.

## Left to the builder

Tone frequencies, lengths and gain (keep them short and quiet), sheet styling
within the kit.
