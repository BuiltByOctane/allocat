/**
 * Voice log capture, framework-free so it can be tested: mic check -> token
 * from /api/ai/voice/session -> ElevenLabs Scribe realtime. useVoiceCapture
 * wraps it for React.
 *
 * Every await in start() is followed by a generation check, so stop() while
 * connecting and dispose() (screen left) cancel the start before any mic or
 * socket opens.
 */
import type { VoiceLanguageCode } from "@/lib/ai/voice/languages";

export type CaptureStatus = "idle" | "connecting" | "listening" | "stopped" | "error";
export type CaptureError =
  | "mic-denied"
  | "mic-insecure"
  | "mic-unavailable"
  | "busy"
  | "offline"
  | "failed"
  | "premium";

export interface CaptureState {
  status: CaptureStatus;
  error: CaptureError | null;
  partial: string;
  transcript: string;
}

/** The slice of the ElevenLabs connection the controller uses. */
export interface ScribeConn {
  on(event: string, cb: (data?: unknown) => void): void;
  commit(): void;
  close(): void;
}

export interface ScribeLib {
  /** languageCode: an ISO-639-1 code, or undefined to let Scribe detect it. */
  connect(token: string, languageCode?: string): ScribeConn;
  events: {
    SESSION_STARTED: string;
    PARTIAL_TRANSCRIPT: string;
    COMMITTED_TRANSCRIPT: string;
    ERROR: string;
    AUTH_ERROR: string;
    QUOTA_EXCEEDED: string;
    CLOSE: string;
  };
}

export interface CaptureDeps {
  /**
   * Ask for the microphone (and release it); throws a DOMException when it
   * cannot be had. An error named "InsecureContextError" means the page is not
   * a secure context (http on a LAN address), where the browser hides the API.
   */
  probeMic(): Promise<void>;
  fetchSession(): Promise<Response>;
  loadScribe(): Promise<ScribeLib>;
  onStarted?(): void;
}

const SILENCE_MS = 8_000;
const FLUSH_MS = 1_500;
/** Errors the server sends that do not end the session. */
const NON_FATAL = new Set(["commit_throttled", "insufficient_audio_activity"]);

/** Device trouble, not a refusal: no input, held by another app, or no API. */
const MIC_UNAVAILABLE = new Set([
  "NotFoundError",
  "NotReadableError",
  "OverconstrainedError",
  "NotSupportedError",
  "AbortError",
]);

function isMicDenied(error: unknown): boolean {
  const e = error as { name?: unknown; error?: unknown; message?: unknown } | null;
  if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) return true;
  const text = `${typeof e?.error === "string" ? e.error : ""} ${typeof e?.message === "string" ? e.message : ""}`;
  return /permission|notallowed|denied/i.test(text);
}

/**
 * Why the mic could not be opened. Only a real refusal is "mic-denied": an
 * http page (no mediaDevices at all) or a missing device used to read as a
 * denial too, which told users with the permission on to go and allow it.
 * `otherwise` is what an unrecognised error means at the call site.
 */
export function micError(error: unknown, otherwise: CaptureError = "mic-denied"): CaptureError {
  const name = (error as { name?: unknown } | null)?.name;
  if (name === "InsecureContextError") return "mic-insecure";
  if (isMicDenied(error)) return "mic-denied";
  if (typeof name === "string" && MIC_UNAVAILABLE.has(name)) return "mic-unavailable";
  return otherwise;
}

export class VoiceCaptureController {
  private state: CaptureState = { status: "idle", error: null, partial: "", transcript: "" };
  private conn: ScribeConn | null = null;
  private gen = 0;
  private disposed = false;
  private sessionId = "";
  private timers: { max?: ReturnType<typeof setTimeout>; silence?: ReturnType<typeof setTimeout>; flush?: ReturnType<typeof setTimeout> } = {};

  constructor(
    private deps: CaptureDeps,
    private onState: (state: CaptureState) => void,
    private onCommitted: (transcript: string, sessionId: string) => void,
  ) {}

  private set(patch: Partial<CaptureState>) {
    this.state = { ...this.state, ...patch };
    if (!this.disposed) this.onState(this.state);
  }

  private clearTimers() {
    clearTimeout(this.timers.max);
    clearTimeout(this.timers.silence);
    clearTimeout(this.timers.flush);
    this.timers = {};
  }

  private closeNow() {
    this.clearTimers();
    const conn = this.conn;
    this.conn = null;
    try {
      conn?.close();
    } catch {
      /* already closed */
    }
  }

  private fail(error: CaptureError) {
    this.gen += 1;
    this.closeNow();
    this.set({ status: "error", error, partial: "" });
  }

  private armSilence() {
    clearTimeout(this.timers.silence);
    this.timers.silence = setTimeout(() => this.stop(), SILENCE_MS);
  }

  get busy(): boolean {
    return this.state.status === "connecting" || this.state.status === "listening";
  }

  async start(language: VoiceLanguageCode = "auto"): Promise<void> {
    if (this.disposed || this.busy) return;
    // A previous recording may still be flushing its last phrase.
    if (this.conn) this.closeNow();
    const gen = ++this.gen;
    const live = () => gen === this.gen && !this.disposed;
    this.set({ status: "connecting", error: null, partial: "", transcript: "" });

    try {
      await this.deps.probeMic();
    } catch (e) {
      if (live()) this.fail(micError(e));
      return;
    }
    if (!live()) return;

    let token: string;
    let maxSeconds = 60;
    try {
      const res = await this.deps.fetchSession();
      if (!live()) return;
      if (res.status === 402) return this.fail("premium");
      if (res.status === 429) return this.fail("busy");
      if (!res.ok) return this.fail("failed");
      const data = (await res.json()) as { token: string; sessionId: string; maxSeconds?: number };
      if (!live()) return;
      token = data.token;
      this.sessionId = data.sessionId;
      if (typeof data.maxSeconds === "number") maxSeconds = data.maxSeconds;
    } catch {
      if (live()) this.fail(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "failed");
      return;
    }

    let lib: ScribeLib;
    try {
      lib = await this.deps.loadScribe();
    } catch {
      if (live()) this.fail("failed");
      return;
    }
    if (!live()) return;

    const ev = lib.events;
    let conn: ScribeConn;
    try {
      conn = lib.connect(token, language === "auto" ? undefined : language);
    } catch (e) {
      this.fail(micError(e, "failed"));
      return;
    }
    this.conn = conn;
    const mine = () => this.conn === conn;

    conn.on(ev.SESSION_STARTED, () => {
      if (!mine() || !live()) return;
      this.set({ status: "listening" });
      this.deps.onStarted?.();
      this.timers.max = setTimeout(() => this.stop(), maxSeconds * 1000);
      this.armSilence();
    });
    conn.on(ev.PARTIAL_TRANSCRIPT, (data) => {
      if (!mine()) return;
      const text = (data as { text?: string } | undefined)?.text ?? "";
      this.set({ partial: text });
      if (text && this.state.status === "listening") this.armSilence();
    });
    conn.on(ev.COMMITTED_TRANSCRIPT, (data) => {
      if (!mine()) return;
      const text = ((data as { text?: string } | undefined)?.text ?? "").trim();
      if (!text) {
        this.set({ partial: "" });
        return;
      }
      const full = `${this.state.transcript} ${text}`.trim();
      this.set({ transcript: full, partial: "" });
      this.onCommitted(full, this.sessionId);
      if (this.state.status === "listening") this.armSilence();
    });
    const onError = (data?: unknown) => {
      if (!mine()) return;
      const type = (data as { message_type?: unknown } | undefined)?.message_type;
      if (typeof type === "string" && NON_FATAL.has(type)) return;
      this.fail(micError(data, "failed"));
    };
    conn.on(ev.ERROR, onError);
    conn.on(ev.AUTH_ERROR, onError);
    conn.on(ev.QUOTA_EXCEEDED, onError);
    conn.on(ev.CLOSE, () => {
      if (!mine()) return;
      this.clearTimers();
      this.conn = null;
      if (this.state.status !== "error") this.set({ status: "stopped", partial: "" });
    });
  }

  stop(): void {
    if (this.state.status === "connecting") {
      // Cancel the start: every await in start() checks the generation.
      this.gen += 1;
      this.closeNow();
      this.set({ status: "stopped" });
      return;
    }
    const conn = this.conn;
    if (!conn) return;
    clearTimeout(this.timers.max);
    clearTimeout(this.timers.silence);
    this.set({ status: "stopped" });
    if (this.state.partial) {
      try {
        // Ask for the phrase still being spoken, then close.
        conn.commit();
        this.timers.flush = setTimeout(() => this.closeNow(), FLUSH_MS);
        return;
      } catch {
        /* socket not open: close below */
      }
    }
    this.closeNow();
  }

  dispose(): void {
    this.disposed = true;
    this.gen += 1;
    this.closeNow();
  }
}
