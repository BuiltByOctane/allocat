"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/client";
import {
  VoiceCaptureController,
  type CaptureDeps,
  type CaptureState,
  type ScribeConn,
} from "./captureController";
import type { VoiceLanguageCode } from "@/lib/ai/voice/languages";

export type { CaptureError, CaptureStatus } from "./captureController";

/**
 * No echo cancellation: nothing plays through the speaker while recording
 * except the short cues, and on Android echo cancellation puts the audio in
 * call mode, whose switch on and off cuts off the start and end chimes.
 */
const MIC_CONSTRAINTS = { echoCancellation: false, noiseSuppression: true, autoGainControl: true };

async function probeMic(): Promise<void> {
  // An http page that is not localhost (the LAN dev-server test build) is not a
  // secure context: the browser and the Android WebView hide mediaDevices, so
  // no permission prompt can ever show. Say so instead of "not allowed".
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    throw Object.assign(new Error("Microphone needs a secure (https) page"), { name: "InsecureContextError" });
  }
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error("No microphone API"), { name: "NotSupportedError" });
  }
  // On Android, Capacitor's WebChromeClient turns this into the RECORD_AUDIO
  // runtime prompt when the app does not hold it yet, and grants the page
  // capture once it does.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS });
  for (const t of stream.getTracks()) t.stop();
}

const deps: CaptureDeps = {
  probeMic,
  fetchSession: () => fetch("/api/ai/voice/session", { method: "POST" }),
  async loadScribe() {
    const { Scribe, CommitStrategy, RealtimeEvents } = await import("@elevenlabs/client");
    return {
      connect: (token: string, languageCode?: string) =>
        Scribe.connect({
          token,
          modelId: "scribe_v2_realtime",
          ...(languageCode ? { languageCode } : {}),
          commitStrategy: CommitStrategy.VAD,
          vadSilenceThresholdSecs: 1,
          microphone: MIC_CONSTRAINTS,
        }) as unknown as ScribeConn,
      events: RealtimeEvents,
    };
  },
  onStarted: () => track("voice_session_started"),
};

const INITIAL: CaptureState = { status: "idle", error: null, partial: "", transcript: "" };

/**
 * Voice log microphone -> ElevenLabs Scribe realtime (see captureController).
 * Partial text shows live; each committed phrase is handed to onCommitted with
 * the whole transcript so far. Leaving the screen disposes the controller,
 * which also cancels a start still fetching its token.
 */
export function useVoiceCapture(opts: { onCommitted(transcript: string, sessionId: string): void }) {
  const [state, setState] = useState<CaptureState>(INITIAL);
  const onCommittedRef = useRef(opts.onCommitted);
  const ctlRef = useRef<VoiceCaptureController | null>(null);

  useEffect(() => {
    onCommittedRef.current = opts.onCommitted;
  }, [opts.onCommitted]);

  useEffect(() => {
    const ctl = new VoiceCaptureController(deps, setState, (t, id) => onCommittedRef.current(t, id));
    ctlRef.current = ctl;
    // Warm the SDK so its iOS audio unlock is in place before the first tap.
    void import("@elevenlabs/client").catch(() => {});
    return () => {
      ctl.dispose();
      ctlRef.current = null;
    };
  }, []);

  const start = useCallback(async (language?: VoiceLanguageCode) => {
    await ctlRef.current?.start(language);
  }, []);
  const stop = useCallback(() => ctlRef.current?.stop(), []);

  return { ...state, start, stop };
}
