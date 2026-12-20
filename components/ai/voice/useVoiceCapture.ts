"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeConnection } from "@elevenlabs/client";
import { track } from "@/lib/analytics/client";

export type CaptureStatus = "idle" | "connecting" | "listening" | "stopped" | "error";
export type CaptureError = "mic-denied" | "busy" | "offline" | "failed";

const SILENCE_MS = 8_000;
/** Time allowed for the last phrase to come back after stop. */
const FLUSH_MS = 1_500;

function isMicDenied(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "NotAllowedError" || name === "SecurityError" || name === "NotFoundError";
}

/**
 * Voice log microphone -> ElevenLabs Scribe realtime. The server mints a
 * single-use token (/api/ai/voice/session); the browser streams the mic
 * straight to ElevenLabs. Partial text shows live; each committed phrase
 * (voice activity detection) is appended to the transcript and handed to
 * onCommitted with the whole transcript so far. Stops on tap, after the
 * session's max length, or after 8 s with nothing new heard.
 */
export function useVoiceCapture(opts: { onCommitted(transcript: string, sessionId: string): void }) {
  const [status, setStatus] = useState<CaptureStatus>("idle");
  const [error, setError] = useState<CaptureError | null>(null);
  const [partial, setPartial] = useState("");
  const [transcript, setTranscript] = useState("");

  const connRef = useRef<RealtimeConnection | null>(null);
  const transcriptRef = useRef("");
  const partialRef = useRef("");
  const sessionRef = useRef("");
  const timers = useRef<{ max?: ReturnType<typeof setTimeout>; silence?: ReturnType<typeof setTimeout>; flush?: ReturnType<typeof setTimeout> }>({});
  const onCommittedRef = useRef(opts.onCommitted);

  useEffect(() => {
    onCommittedRef.current = opts.onCommitted;
  }, [opts.onCommitted]);

  const clearTimers = () => {
    clearTimeout(timers.current.max);
    clearTimeout(timers.current.silence);
    clearTimeout(timers.current.flush);
    timers.current = {};
  };

  const closeNow = useCallback(() => {
    clearTimers();
    const conn = connRef.current;
    connRef.current = null;
    conn?.close();
  }, []);

  const stop = useCallback(() => {
    const conn = connRef.current;
    if (!conn) return;
    clearTimeout(timers.current.max);
    clearTimeout(timers.current.silence);
    setStatus("stopped");
    if (partialRef.current) {
      // Ask for the phrase still being spoken, then close.
      conn.commit();
      timers.current.flush = setTimeout(closeNow, FLUSH_MS);
    } else {
      closeNow();
    }
  }, [closeNow]);

  const fail = useCallback(
    (kind: CaptureError) => {
      closeNow();
      setError(kind);
      setStatus("error");
      setPartial("");
      partialRef.current = "";
    },
    [closeNow],
  );

  const armSilence = useCallback(() => {
    clearTimeout(timers.current.silence);
    timers.current.silence = setTimeout(stop, SILENCE_MS);
  }, [stop]);

  const start = useCallback(async () => {
    if (connRef.current) return;
    setError(null);
    setPartial("");
    partialRef.current = "";
    setTranscript("");
    transcriptRef.current = "";
    setStatus("connecting");

    let token: string;
    let maxSeconds = 60;
    try {
      const res = await fetch("/api/ai/voice/session", { method: "POST" });
      if (res.status === 429) return fail("busy");
      if (!res.ok) return fail("failed");
      const data = (await res.json()) as { token: string; sessionId: string; maxSeconds?: number };
      token = data.token;
      sessionRef.current = data.sessionId;
      if (typeof data.maxSeconds === "number") maxSeconds = data.maxSeconds;
    } catch {
      return fail(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "failed");
    }

    try {
      const { Scribe, CommitStrategy, RealtimeEvents } = await import("@elevenlabs/client");
      const conn = Scribe.connect({
        token,
        modelId: "scribe_v2_realtime",
        commitStrategy: CommitStrategy.VAD,
        vadSilenceThresholdSecs: 1,
        microphone: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      connRef.current = conn;

      conn.on(RealtimeEvents.SESSION_STARTED, () => {
        if (connRef.current !== conn) return;
        setStatus("listening");
        track("voice_session_started");
        timers.current.max = setTimeout(stop, maxSeconds * 1000);
        armSilence();
      });
      conn.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (data) => {
        if (connRef.current !== conn && !timers.current.flush) return;
        const text = data.text ?? "";
        partialRef.current = text;
        setPartial(text);
        if (text) armSilence();
      });
      conn.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (data) => {
        const text = (data.text ?? "").trim();
        partialRef.current = "";
        setPartial("");
        if (!text) return;
        const full = `${transcriptRef.current} ${text}`.trim();
        transcriptRef.current = full;
        setTranscript(full);
        onCommittedRef.current(full, sessionRef.current);
        if (connRef.current === conn) armSilence();
      });
      const onError = (e: unknown) => {
        if (connRef.current !== conn) return;
        fail(isMicDenied(e) ? "mic-denied" : "failed");
      };
      conn.on(RealtimeEvents.ERROR, onError);
      conn.on(RealtimeEvents.AUTH_ERROR, onError);
      conn.on(RealtimeEvents.QUOTA_EXCEEDED, onError);
      conn.on(RealtimeEvents.CLOSE, () => {
        if (connRef.current !== conn) return;
        clearTimers();
        connRef.current = null;
        setStatus((s) => (s === "error" ? s : "stopped"));
      });
    } catch (e) {
      fail(isMicDenied(e) ? "mic-denied" : "failed");
    }
  }, [armSilence, fail, stop]);

  useEffect(() => closeNow, [closeNow]);

  return { status, error, partial, transcript, start, stop };
}
