"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Icon } from "@/components/ui/Icon";
import { ChatHeader, NewChatButton } from "../ChatChrome";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useAllocatePicker } from "@/lib/hooks/useAllocatePicker";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { fixedOrder } from "@/lib/budget/fixedCategories";
import type { VoiceCandidateItem, VoiceSpend } from "@/lib/ai/voice/spends";
import { useVoiceCapture, type CaptureError } from "./useVoiceCapture";
import { useVoiceRows } from "./useVoiceRows";
import { voiceGate } from "./voiceGate";
import { createCoalescer } from "./coalesce";
import { VoiceRow } from "./VoiceRow";
import { useNativeBuild } from "@/lib/hooks/useNativeBuild";
import { PremiumSheet } from "../premium/PremiumSheet";
import { useRefreshAiAccess } from "../premium/useAiAccess";
import { Sheet } from "@/components/kit";
import { VOICE_LANGUAGES, voiceLanguageName, type VoiceLanguageCode } from "@/lib/ai/voice/languages";
import { saveVoiceLanguage, useVoiceLanguage } from "./voiceLanguage";
import { cueForTransition, playVoiceCue, unlockVoiceSounds } from "./voiceSounds";
import { buildParseBody, type ParseRequest } from "./parseBody";
import { SmsReader } from "@/lib/native/SmsReader";

/** Android: the system prompt will not show again once denied, so send the user to Settings. */
const NATIVE_MIC_DENIED = "AlloCat isn't allowed to use the microphone. Turn it on in Settings, then tap to try again.";

const ERROR_TEXT: Record<CaptureError, string> = {
  "mic-denied": "Allow the microphone for this site in your browser, then tap to try again.",
  "mic-insecure": "The microphone only works on a secure (https) page. Open AlloCat over https to use Voice log.",
  "mic-unavailable": "Couldn't open the microphone. Check that no other app is using it, then try again.",
  busy: "Give it a minute and try again.",
  offline: "You're offline. Connect and try again.",
  failed: "Couldn't hear that. Try again.",
  premium: "You're out of Voice log recordings right now. Open Premium to see your options.",
};

/**
 * Voice log (allocat-design chat.html?mode=voice): tap the orb, say what you
 * spent, and allocate each spend picked up from it. See
 * docs/superpowers/specs/2026-12-20-voice-log-design.md.
 */
export default function VoiceScreen({
  active = true,
  onBack,
  onNew,
}: {
  /** False while parked behind the hub: the mic stops, the rows stay. */
  active?: boolean;
  onBack(): void;
  /** Clears the rows and starts Voice log over. */
  onNew?(): void;
}) {
  const flags = useAppFlags();
  const build = useNativeBuild();
  const picker = useAllocatePicker(true);
  const { code: currency } = useCurrency();
  const fmt = useFormatCurrency();
  const haptic = useHaptic();
  const { rows, replace, allocate, undo, setCategory, allocatedFor } = useVoiceRows();
  /** Parse trouble to show under the orb: a failed read, or the recording used its reads. */
  const [parseNotice, setParseNotice] = useState<"failed" | "full" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const language = useVoiceLanguage();
  const [langOpen, setLangOpen] = useState(false);
  /** The language the current recording was started with (the chip may change after). */
  const recordingLangRef = useRef<VoiceLanguageCode>("auto");

  const items = useMemo(() => picker.data?.items ?? [], [picker.data]);
  const categories = useMemo(
    () =>
      [...(picker.data?.categories ?? [])].sort((a, b) => fixedOrder(a.name) - fixedOrder(b.name)),
    [picker.data],
  );
  const candidates = useMemo<VoiceCandidateItem[]>(
    () => items.map((i) => ({ id: i.id, name: i.itemName, category: i.categoryName })),
    [items],
  );

  const parse = useCallback(
    async (req: ParseRequest) => {
      const { sessionId } = req;
      try {
        const res = await fetch("/api/ai/voice/parse", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            buildParseBody(req, { items: candidates, allocated: allocatedFor(sessionId), currency }),
          ),
        });
        if (res.status === 429) {
          setParseNotice("full");
          return;
        }
        if (!res.ok) {
          setParseNotice("failed");
          return;
        }
        const data = (await res.json()) as { spends: VoiceSpend[] };
        setParseNotice(null);
        replace(data.spends, sessionId);
      } catch {
        setParseNotice("failed");
      }
    },
    [candidates, currency, replace, allocatedFor],
  );

  // One parse at a time; phrases said meanwhile collapse into the newest
  // transcript (which already contains them).
  const parseRef = useRef(parse);
  useEffect(() => {
    parseRef.current = parse;
  }, [parse]);
  const pushParseRef = useRef<((v: ParseRequest) => void) | null>(null);
  const onCommitted = useCallback((transcript: string, sessionId: string) => {
    pushParseRef.current ??= createCoalescer((v: ParseRequest) => parseRef.current(v));
    // Stamp the phrase now: it may be parsed after the next recording starts.
    pushParseRef.current({ transcript, sessionId, language: recordingLangRef.current });
  }, []);

  const capture = useVoiceCapture({ onCommitted });
  const listening = capture.status === "listening" || capture.status === "connecting";

  // Parked behind the hub (back): never keep the mic open out of sight.
  useEffect(() => {
    if (!active && listening) capture.stop();
  }, [active, listening, capture]);
  const refreshAccess = useRefreshAiAccess();
  const [premiumDismissed, setPremiumDismissed] = useState(false);
  const premiumOpen = capture.error === "premium" && !premiumDismissed;

  // Cues: the start chime plays in the tap (below); this plays the end note
  // when listening stops by itself, and a low tone on an error. Leaving the
  // screen disposes the capture without a status change, so it stays silent.
  const prevStatusRef = useRef(capture.status);
  /** A tap already played the end note; the status change must not play it again. */
  const tapStoppedRef = useRef(false);
  useEffect(() => {
    const cue = cueForTransition(prevStatusRef.current, capture.status);
    prevStatusRef.current = capture.status;
    const tapStopped = tapStoppedRef.current;
    tapStoppedRef.current = false;
    if (!cue || (cue === "stop" && tapStopped)) return;
    playVoiceCue(cue);
    if (cue === "error") haptic.error();
  }, [capture.status, haptic]);

  // A recording spends the free try (or is refused): refresh the card badges.
  useEffect(() => {
    if (capture.status === "listening" || capture.error === "premium") refreshAccess();
  }, [capture.status, capture.error, refreshAccess]);

  const gate =
    build === undefined || (!picker.isSuccess && !picker.isError)
      ? null
      : voiceGate({
          voiceEnabled: flags.voice_enabled,
          aiEnabled: flags.ai_enabled,
          isNative: Capacitor.isNativePlatform(),
          build,
          hasPlan: categories.length > 0,
          loadFailed: picker.isError,
        });

  const onOrb = () => {
    unlockVoiceSounds();
    haptic.light();
    if (listening) {
      // Played here, inside the tap, so it is heard even while the mic is
      // still flushing the last phrase (that can take a second or two).
      playVoiceCue("stop");
      tapStoppedRef.current = capture.status === "listening";
      capture.stop();
    } else {
      // Before the mic opens, so Android switching it on does not cut it off.
      playVoiceCue("start");
      setParseNotice(null);
      setPremiumDismissed(false);
      recordingLangRef.current = language;
      void capture.start(language);
    }
  };

  const status =
    capture.status === "connecting"
      ? "Getting ready…"
      : capture.status === "listening"
        ? "Listening…"
        : capture.status === "idle"
          ? "Tap the orb to speak"
          : "Tap the orb to speak again";
  const spoken = `${capture.transcript} ${capture.partial}`.trim();

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const defaultCategory = (name: string) => categories.find((c) => c.name === name)?.id ?? null;

  const single = rows.length === 1;
  const sheet = rows.length > 1;

  return (
    <div className="chat-screen is-voice" data-no-ptr>
      <ChatHeader
        onBack={onBack}
        action={
          onNew && rows.length > 0 ? (
            <NewChatButton
              label="New voice log"
              disabled={listening}
              onClick={() => {
                haptic.light();
                onNew();
              }}
            />
          ) : null
        }
      />

      {gate && gate !== "ok" ? (
        <div className="voice-gate">
          <span className="voice-gate-icon tone-pink">
            <Icon name="solar:microphone-bold" />
          </span>
          <h2 className="section-title">
            {gate === "no-plan"
              ? "Make a budget first"
              : gate === "update-app"
                ? "Update the app"
                : gate === "load-failed"
                  ? "Couldn't load your budget"
                  : "Voice log is off"}
          </h2>
          <p className="voice-gate-text">
            {gate === "no-plan"
              ? "Voice log puts what you say into your budget items, so this cycle needs a plan."
              : gate === "update-app"
                ? "Update AlloCat from the Play Store to use Voice log."
                : gate === "load-failed"
                  ? "Voice log needs your budget items. Try again."
                  : "Voice log is switched off for now. Try again later."}
          </p>
          {gate === "no-plan" ? (
            <Link className="btn btn--primary" href="/budget">
              Go to Budget
            </Link>
          ) : gate === "load-failed" ? (
            <button type="button" className="btn btn--primary" onClick={() => void picker.refetch()}>
              Try again
            </button>
          ) : null}
        </div>
      ) : (
        <section
          className={[
            "voice-panel",
            listening ? "is-listening" : "",
            spoken ? "has-speech" : "",
            single ? "has-single-item" : "",
            sheet ? "has-item-sheet" : "",
            sheet && expanded ? "is-items-expanded" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-label="Voice log"
        >
          <div className="voice-stage">
            <button
              type="button"
              className="voice-orb"
              aria-label={listening ? "Stop listening" : "Start listening"}
              disabled={!gate}
              onClick={onOrb}
            >
              <span className="voice-orb-core">
                <span />
                <span />
              </span>
            </button>
            <h2 className="voice-status" aria-live="polite">
              {status}
            </h2>
            <p className="voice-transcript">
              {spoken || "Say what you spent, like “240 on coffee and 90 for the metro”."}
            </p>
            {capture.error === "mic-denied" && Capacitor.isNativePlatform() ? (
              <>
                <p className="voice-error" role="alert">
                  {NATIVE_MIC_DENIED}
                </p>
                <button
                  type="button"
                  className="btn btn--tinted btn--sm voice-settings-btn"
                  onClick={() => void SmsReader.openAppSettings().catch(() => {})}
                >
                  Open settings
                </button>
              </>
            ) : capture.error ? (
              <p className="voice-error" role="alert">
                {ERROR_TEXT[capture.error]}
              </p>
            ) : parseNotice ? (
              <p className="voice-error" role="alert">
                {parseNotice === "full"
                  ? "That's a lot in one go. Stop and start again."
                  : "Couldn't read that. Try again."}
              </p>
            ) : null}
            <button
              type="button"
              className="voice-lang-chip"
              aria-label={`Spoken language: ${voiceLanguageName(language)}. Change`}
              disabled={!gate || listening}
              onClick={() => setLangOpen(true)}
            >
              <Icon name="solar:global-linear" />
              <span>{voiceLanguageName(language)}</span>
              <Icon name="solar:alt-arrow-down-linear" />
            </button>
          </div>

          <div className="voice-backdrop" onClick={() => setExpanded(false)} />

          <div className={`voice-items${sheet ? " is-sheet" : ""}${sheet && expanded ? " is-expanded" : ""}`} hidden={rows.length === 0}>
            <span className="sheet-handle" />
            <div className="voice-items-header">
              <h3 className="voice-items-label">Picked up from what you said</h3>
              <button
                type="button"
                className="section-link"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? "Show less" : "View all"}
              </button>
            </div>
            <ul className="list voice-item-list">
              {rows.map((row) => {
                const item = row.itemId ? itemById.get(row.itemId) : undefined;
                const categoryId = row.createCategoryId ?? defaultCategory(row.category);
                return (
                  <VoiceRow
                    key={row.key}
                    row={row}
                    amountLabel={fmt(row.amount)}
                    itemName={item?.itemName ?? null}
                    itemIcon={item?.icon ?? null}
                    categories={categories}
                    categoryId={categoryId}
                    onPickCategory={(id) => {
                      haptic.selection();
                      setCategory(row.key, id);
                    }}
                    onAllocate={() => void allocate(row.key, item?.itemName ?? row.name, categoryId ?? undefined)}
                    onUndo={() => void undo(row.key)}
                  />
                );
              })}
            </ul>
          </div>
        </section>
      )}
      <Sheet open={langOpen} onOpenChange={setLangOpen} title="Spoken language">
        <ul className="list sheet-fill">
          {VOICE_LANGUAGES.map((l) => {
            const selected = l.code === language;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  className="row"
                  aria-pressed={selected}
                  onClick={() => {
                    saveVoiceLanguage(l.code);
                    setLangOpen(false);
                  }}
                >
                  <span className="row-body">
                    <span className="row-title">{l.name}</span>
                    {l.native && <span className="row-subtitle">{l.native}</span>}
                  </span>
                  {selected && <Icon name="solar:check-circle-bold" className="voice-lang-check" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>
      <PremiumSheet open={premiumOpen} onOpenChange={(o) => setPremiumDismissed(!o)} />
    </div>
  );
}
