import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceCaptureController, micError, type CaptureDeps, type CaptureState } from "./captureController";

const Events = {
  SESSION_STARTED: "session_started",
  PARTIAL_TRANSCRIPT: "partial_transcript",
  COMMITTED_TRANSCRIPT: "committed_transcript",
  ERROR: "error",
  AUTH_ERROR: "auth_error",
  QUOTA_EXCEEDED: "quota_exceeded",
  CLOSE: "close",
};

function fakeConn() {
  const listeners: Record<string, ((d?: unknown) => void)[]> = {};
  return {
    listeners,
    on: vi.fn((e: string, cb: (d?: unknown) => void) => {
      (listeners[e] ??= []).push(cb);
    }),
    emit(e: string, d?: unknown) {
      for (const cb of listeners[e] ?? []) cb(d);
    },
    commit: vi.fn(),
    close: vi.fn(),
  };
}

function okSession() {
  return new Response(JSON.stringify({ token: "t", sessionId: "s1", maxSeconds: 60 }), { status: 200 });
}

function setup(over: Partial<CaptureDeps> = {}) {
  const conn = fakeConn();
  const connect = vi.fn(() => conn);
  const deps: CaptureDeps = {
    probeMic: vi.fn(async () => {}),
    fetchSession: vi.fn(async () => okSession()),
    loadScribe: vi.fn(async () => ({ connect, events: Events })),
    onStarted: vi.fn(),
    ...over,
  };
  const states: CaptureState[] = [];
  const committed: [string, string][] = [];
  const ctl = new VoiceCaptureController(deps, (s) => states.push(s), (t, id) => committed.push([t, id]));
  const last = () => states[states.length - 1];
  return { ctl, deps, conn, connect, last, committed };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("VoiceCaptureController", () => {
  beforeEach(() => vi.useRealTimers());
  afterEach(() => vi.useRealTimers());

  it("asks for the mic first: a denied mic spends no session", async () => {
    const { ctl, deps, last } = setup({
      probeMic: vi.fn(async () => {
        throw Object.assign(new Error("no"), { name: "NotAllowedError" });
      }),
    });
    await ctl.start();
    expect(last()).toMatchObject({ status: "error", error: "mic-denied" });
    expect(deps.fetchSession).not.toHaveBeenCalled();
  });

  it("an http page is not a denial: says https is needed and spends no session", async () => {
    const { ctl, deps, last } = setup({
      probeMic: vi.fn(async () => {
        throw Object.assign(new Error("insecure"), { name: "InsecureContextError" });
      }),
    });
    await ctl.start();
    expect(last()).toMatchObject({ status: "error", error: "mic-insecure" });
    expect(deps.fetchSession).not.toHaveBeenCalled();
  });

  it("a missing or busy mic is not a denial", async () => {
    const { ctl, deps, last } = setup({
      probeMic: vi.fn(async () => {
        throw Object.assign(new Error("busy"), { name: "NotReadableError" });
      }),
    });
    await ctl.start();
    expect(last()).toMatchObject({ status: "error", error: "mic-unavailable" });
    expect(deps.fetchSession).not.toHaveBeenCalled();
  });

  it("maps the SDK's permission error payload to mic-denied", async () => {
    const { ctl, conn, last } = setup();
    await ctl.start();
    conn.emit(Events.SESSION_STARTED);
    conn.emit(Events.ERROR, { message_type: "error", error: "Permission denied" });
    expect(last()).toMatchObject({ status: "error", error: "mic-denied" });
  });

  it("stop while connecting cancels: no connection opens", async () => {
    let release!: (r: Response) => void;
    const { ctl, connect, last } = setup({ fetchSession: vi.fn(() => new Promise<Response>((r) => (release = r))) });
    const started = ctl.start();
    await flush();
    ctl.stop();
    release(okSession());
    await started;
    expect(connect).not.toHaveBeenCalled();
    expect(last().status).toBe("stopped");
  });

  it("dispose during the token fetch never opens the mic", async () => {
    let release!: (r: Response) => void;
    const { ctl, connect } = setup({ fetchSession: vi.fn(() => new Promise<Response>((r) => (release = r))) });
    const started = ctl.start();
    await flush();
    ctl.dispose();
    release(okSession());
    await started;
    expect(connect).not.toHaveBeenCalled();
  });

  it("commit_throttled and insufficient_audio_activity are not fatal", async () => {
    const { ctl, conn, last } = setup();
    await ctl.start();
    conn.emit(Events.SESSION_STARTED);
    conn.emit(Events.ERROR, { message_type: "commit_throttled", error: "slow down" });
    conn.emit(Events.ERROR, { message_type: "insufficient_audio_activity", error: "quiet" });
    expect(last().status).toBe("listening");
  });

  it("stop still closes when commit throws", async () => {
    const { ctl, conn, last } = setup();
    await ctl.start();
    conn.emit(Events.SESSION_STARTED);
    conn.emit(Events.PARTIAL_TRANSCRIPT, { text: "coffee 2" });
    conn.commit.mockImplementation(() => {
      throw new Error("not open");
    });
    ctl.stop();
    expect(conn.close).toHaveBeenCalled();
    expect(last().status).toBe("stopped");
  });

  it("appends committed phrases and hands over the whole transcript", async () => {
    const { ctl, conn, committed, last } = setup();
    await ctl.start();
    conn.emit(Events.SESSION_STARTED);
    conn.emit(Events.COMMITTED_TRANSCRIPT, { text: "240 on coffee" });
    conn.emit(Events.COMMITTED_TRANSCRIPT, { text: "and 90 for the metro" });
    expect(committed).toEqual([
      ["240 on coffee", "s1"],
      ["240 on coffee and 90 for the metro", "s1"],
    ]);
    expect(last().transcript).toBe("240 on coffee and 90 for the metro");
  });

  it("passes the chosen language to Scribe, and none for auto", async () => {
    const a = setup();
    await a.ctl.start("ml");
    expect(a.connect).toHaveBeenCalledWith("t", "ml");
    const b = setup();
    await b.ctl.start();
    expect(b.connect).toHaveBeenCalledWith("t", undefined);
    const c = setup();
    await c.ctl.start("auto");
    expect(c.connect).toHaveBeenCalledWith("t", undefined);
  });

  it("maps a 402 from the session route to premium", async () => {
    const { ctl, last } = setup({ fetchSession: vi.fn(async () => new Response("", { status: 402 })) });
    await ctl.start();
    expect(last()).toMatchObject({ status: "error", error: "premium" });
  });

  it("maps a 429 from the session route to busy", async () => {
    const { ctl, last } = setup({ fetchSession: vi.fn(async () => new Response("", { status: 429 })) });
    await ctl.start();
    expect(last()).toMatchObject({ status: "error", error: "busy" });
  });
});

describe("micError", () => {
  const named = (name: string) => Object.assign(new Error("x"), { name });

  it("only a refusal reads as denied", () => {
    expect(micError(named("NotAllowedError"))).toBe("mic-denied");
    expect(micError(named("SecurityError"))).toBe("mic-denied");
    expect(micError({ error: "Permission denied" }, "failed")).toBe("mic-denied");
  });

  it("an insecure page and device trouble get their own errors", () => {
    expect(micError(named("InsecureContextError"))).toBe("mic-insecure");
    expect(micError(named("NotFoundError"))).toBe("mic-unavailable");
    expect(micError(named("NotSupportedError"))).toBe("mic-unavailable");
    expect(micError(named("NotReadableError"))).toBe("mic-unavailable");
  });

  it("an unknown error falls back to the call site's choice", () => {
    expect(micError(new Error("socket"), "failed")).toBe("failed");
    expect(micError(new Error("odd"))).toBe("mic-denied");
  });
});
