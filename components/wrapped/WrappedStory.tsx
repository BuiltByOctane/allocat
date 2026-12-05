"use client";

import { Volume2, VolumeX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { track } from "@/lib/analytics/client";
import { useWrapped } from "@/lib/hooks/useWrapped";
import type { WrappedPayload } from "@/lib/wrapped/payload";
import type { SlideId } from "@/lib/wrapped/slides";
import { wrappedFontVars } from "./fonts";
import { Reveal } from "./Reveal";
import { SlideBody } from "./Slides";
import { playSample, sfxCount, unlockSfx, type Sample } from "./sfx";
import { useWrappedMusic } from "./useWrappedMusic";
import { FitCanvas, useTextZoom } from "./FitCanvas";
import s from "./wrapped.module.css";

const SLIDE_MS = 6000;

/** One signature clip per slide, timed to land with its headline or count. */
const SLIDE_SOUND: Partial<Record<SlideId, { sample: Sample; at: number; gain?: number; maxDur?: number }>> = {
  intro: { sample: "glimmer", at: 0.25, gain: 0.7, maxDur: 2.4 },
  planned: { sample: "cash-register", at: 0.35 },
  top_categories: { sample: "typewriter-ding", at: 0.9, gain: 0.75 },
  on_plan: { sample: "stamp", at: 1.75 }, // the count settles, then "approved"
  auto_logged: { sample: "notification", at: 0.3, gain: 0.8 },
  debt: { sample: "coin-up", at: 0.35, gain: 0.8 },
  goals: { sample: "tada", at: 1.75, gain: 0.75 },
  net_worth: { sample: "level-up", at: 0.35, gain: 0.8 },
};
const HOLD_MS = 180;

/** Dev preview only (app/dev/wrapped): render a fixed payload, no fetch. */
export function WrappedPreview({ data }: { data: WrappedPayload }) {
  const router = useRouter();
  const zoom = useTextZoom();
  return (
    <div className={`${s.root} ${wrappedFontVars}`} style={{ ["--tz" as string]: String(1 / zoom) }}>
      <Player data={data} onExit={() => router.refresh()} />
    </div>
  );
}

/** Full-screen /wrapped: loading → story player, or a friendly closed/offline state. */
export default function WrappedStory() {
  const router = useRouter();
  const { data: res, isPending, refetch, isFetching } = useWrapped();
  const exit = useCallback(() => router.push("/dashboard"), [router]);

  const failReason = res && !res.ok ? res.reason : null;
  useEffect(() => {
    if (failReason) track("wrapped_load_failed", { reason: failReason });
  }, [failReason]);

  let body;
  if (res?.ok) {
    body = <Player data={res.data} onExit={exit} />;
  } else if (isPending) {
    body = <Message title="opening your envelope…" onExit={exit} />;
  } else if (res && !res.ok && res.reason === "closed") {
    const early = new Date() < new Date(2026, 11, 4);
    body = early ? (
      <Message title="not yet!" text="Your 2026 Wrapped opens on December 4." onExit={exit} />
    ) : (
      <Message title="closed for now" text="Wrapped isn't available right now. Check back soon." onExit={exit} />
    );
  } else {
    body = (
      <Message
        title="couldn't open it"
        text="Check your connection and try again."
        onExit={exit}
        action={{ label: isFetching ? "Trying…" : "Try again", onClick: () => void refetch() }}
      />
    );
  }

  const zoom = useTextZoom();
  // --tz cancels Android's system font scaling on every Wrapped font size.
  return (
    <div className={`${s.root} ${wrappedFontVars}`} style={{ ["--tz" as string]: String(1 / zoom) }}>
      {body}
    </div>
  );
}

function Message({ title, text, onExit, action }: {
  title: string;
  text?: string;
  onExit?: () => void;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className={s.frame}>
      {onExit && (
        <div className={s.top} style={{ justifyContent: "flex-end" }}>
          <button type="button" aria-label="Close" className={s.close} onClick={onExit}><X size={22} /></button>
        </div>
      )}
      <div className={s.slide}>
        <div className={s.center}>
          <span className={`${s.serif} ${s.up}`} style={{ fontSize: 54 }}>{title}</span>
          {text && <span className={s.ui} style={{ fontWeight: 600, fontSize: 15 }}>{text}</span>}
          {action && (
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} style={{ flex: "none", padding: "0 26px" }} onClick={action.onClick}>
              {action.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Player({ data, onExit }: { data: WrappedPayload; onExit: () => void }) {
  const slides = data.slides;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [run, setRun] = useState(0); // remount key for replays
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const id = slides[i];
  const isReveal = id === "reveal";
  const music = useWrappedMusic();

  useEffect(() => {
    track("wrapped_opened", { persona: data.persona.id });
  }, [data.persona.id]);

  useEffect(() => {
    if (isReveal) track("wrapped_completed", { persona: data.persona.id });
  }, [isReveal, data.persona.id]);

  // Sound cues, timed to each slide's entrance animations: a page turn
  // between slides and one signature clip per slide (silent until the first
  // tap unlocks audio, and whenever Wrapped is muted).
  useEffect(() => {
    track("wrapped_slide_viewed", { slide: id });
    if (i > 0 || run > 0) playSample("page-turn", 0, 0.7);
    if (id === "reveal") {
      playSample("glimmer", 0.2, 0.6, 1.6);
      playSample("coin-up", 0.65, 0.7);
      playSample("fanfare", 1.6, 0.75);
      return;
    }
    const counted = id === "on_plan" ? data.stats.cyclesOnPlan : id === "auto_logged" ? data.stats.smsLogged : id === "goals" ? data.stats.goalsReached : 0;
    if (counted > 0) sfxCount(counted, 0.4, 1.3);
    const cue = SLIDE_SOUND[id];
    if (cue) playSample(cue.sample, cue.at, cue.gain ?? 0.85, cue.maxDur);
  }, [i, run, id, data]);

  const next = useCallback(() => setI((v) => Math.min(v + 1, slides.length - 1)), [slides.length]);
  const prev = useCallback(() => setI((v) => Math.max(v - 1, 0)), []);

  // Hold to pause; a short tap navigates.
  const down = () => {
    music.start(); // first tap is the user gesture browsers require for audio
    unlockSfx();
    held.current = false;
    holdTimer.current = setTimeout(() => {
      held.current = true;
      setPaused(true);
    }, HOLD_MS);
  };
  const up = (go: () => void) => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (held.current) setPaused(false);
    else go();
  };

  return (
    <div className={s.frame} style={{ "--slide-ms": `${SLIDE_MS}ms`, "--play": paused ? "paused" : "running" } as CSSProperties}>
      <div className={s.bars} aria-hidden>
        {slides.map((sid, k) => (
          <div key={`${sid}-${run}`} className={`${s.bar} ${k < i || (k === i && isReveal) ? s.barDone : ""}`}>
            {k === i && !isReveal && <span onAnimationEnd={next} style={{ position: "absolute", inset: 0 }} className={s.barNow} />}
          </div>
        ))}
      </div>
      <div className={s.top}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/wrapped/logo.svg" alt="AlloCat" style={{ height: 22, opacity: isReveal ? 0 : 1 }} />
        <div style={{ display: "flex" }}>
          {music.available && (
            <button type="button" aria-label={music.muted ? "Play music" : "Mute music"} className={s.close} onClick={music.toggleMute}>
              {music.muted ? <VolumeX size={21} /> : <Volume2 size={21} />}
            </button>
          )}
          <button type="button" aria-label="Close" className={s.close} onClick={onExit}><X size={22} /></button>
        </div>
      </div>

      <div key={`${id}-${run}`} style={{ position: "absolute", inset: 0 }}>
        {isReveal ? (
          <Reveal data={data} onReplay={() => { setI(0); setRun((r) => r + 1); }} />
        ) : (
          <FitCanvas width={390} height={720} className={s.canvas}>
            <SlideBody id={id} data={data} />
          </FitCanvas>
        )}
      </div>

      {!isReveal && (
        <>
          <div className={s.tapPrev} onPointerDown={down} onPointerUp={up(prev)} onPointerCancel={() => setPaused(false)} />
          <div className={s.tapNext} onPointerDown={down} onPointerUp={up(next)} onPointerCancel={() => setPaused(false)} />
        </>
      )}
      {isReveal && slides.length > 1 && (
        <div className={s.tapPrev} style={{ width: 44, top: 80, bottom: 120 }} onPointerUp={prev} />
      )}
    </div>
  );
}
