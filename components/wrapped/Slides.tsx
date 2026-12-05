"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { formatCurrency } from "@/lib/number-format";
import { coinFor } from "@/lib/wrapped/card-token";
import { formatPct, formatTimeSaved } from "@/lib/wrapped/format";
import type { WrappedPayload } from "@/lib/wrapped/payload";
import type { SlideId } from "@/lib/wrapped/slides";
import { fz } from "./FitCanvas";
import s from "./wrapped.module.css";

/* ── primitives ─────────────────────────────────────────── */

type Font = "serif" | "serif6" | "sans";

/** One headline line; rises in after `delay` seconds. */
function Line({ children, font, size, delay = 0, hl, style }: {
  children: ReactNode;
  font: Font;
  size: number;
  delay?: number;
  /** Highlight bar behind the line: pink (default) or lime. */
  hl?: "pink" | "lime";
  style?: CSSProperties;
}) {
  const text = hl ? <span className={`${s.hl} ${hl === "lime" ? s.hlLime : ""}`}>{children}</span> : children;
  return (
    <span className={`${s.line} ${s[font]} ${s.up}`} style={{ fontSize: fz(size), animationDelay: `${delay}s`, ...style }}>
      {text}
    </span>
  );
}

function Pop({ children, delay, style }: { children: ReactNode; delay: number; style?: CSSProperties }) {
  return (
    <div className={s.pop} style={{ animationDelay: `${delay}s`, ...style }}>
      {children}
    </div>
  );
}

function Bubble({ children, tone }: { children: ReactNode; tone: "green" | "cream" | "yellow" }) {
  return <span className={`${s.bubble} ${s[tone]}`}>{children}</span>;
}

function Pill({ children }: { children: ReactNode }) {
  return <span className={s.pill}>{children}</span>;
}

/** 3D sticker in the margins. Never place one over a text line. */
function Sticker({ name, src, size, style, motion = "float", delay = 0.9 }: {
  name?: string;
  src?: string;
  size: number;
  style: CSSProperties;
  motion?: "float" | "floatB" | "twinkle";
  delay?: number;
}) {
  return (
    <div className={`${s.sticker} ${s.pop} ${s[motion]}`} style={{ width: size, height: size, animationDelay: `${delay}s`, ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src ?? `/wrapped/3d/${name}.png`} alt="" />
    </div>
  );
}

/** Counts from 0 to `to` once the slide shows. */
function CountUp({ to }: { to: number }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return;
    const c = animate(0, to, { duration: 1.3, delay: 0.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [to, reduce]);
  return <>{n}</>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthOf = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1] ?? "";
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
/** Headline size that keeps long amounts on one line in a 390px-wide frame. */
const fitSize = (text: string, max: number) => Math.max(34, Math.min(max, Math.floor(560 / Math.max(text.length, 1))));

/* ── slides ─────────────────────────────────────────────── */

export function SlideBody({ id, data }: { id: Exclude<SlideId, "reveal">; data: WrappedPayload }) {
  const st = data.stats;
  const coin = coinFor(st.currency);

  switch (id) {
    case "intro":
      return (
        <div className={s.slide}>
          <Pop delay={1} style={{ alignSelf: "flex-start", marginTop: 8 }}>
            <Bubble tone="green">Budgets, Goals<br />And Every Spend</Bubble>
          </Pop>
          <Sticker src={coin} size={64} style={{ right: 18, top: 110 }} />
          <div className={s.stack}>
            <Line font="serif" size={82} delay={0.1}>your</Line>
            <Line font="sans" size={74} delay={0.25} hl="pink">2026</Line>
            <Line font="serif" size={82} delay={0.4}>money,</Line>
            <Line font="serif" size={82} delay={0.55}>wrapped.</Line>
          </div>
          <Pop delay={1.2} style={{ alignSelf: "center", marginBottom: 70 }}><Pill>This Year&apos;s Recap</Pill></Pop>
          <Sticker name="money-bag" size={58} style={{ left: 18, bottom: 60 }} motion="floatB" delay={1.3} />
          <Sticker name="wallet" size={54} style={{ right: 22, bottom: 64 }} delay={1.5} />
          <div className={`${s.ui}`} style={{ textAlign: "center", fontSize: fz(12), fontWeight: 700, color: "#555" }}>tap to start ›</div>
        </div>
      );

    case "planned": {
      const amount = formatCurrency(st.plannedTotal, { code: st.currency });
      return (
        <div className={s.slide}>
          <Pop delay={1}><Pill>Your Plan</Pill></Pop>
          <Sticker name="wallet" size={56} style={{ right: 18, top: 100 }} />
          <div className={s.stack}>
            <Line font="serif6" size={44} delay={0.1}>you planned</Line>
            <Line font="sans" size={fitSize(amount, 64)} delay={0.25} hl="lime" style={{ margin: "10px 0" }}>{amount}</Line>
            <Line font="serif" size={56} delay={0.4}>across {st.categoryCount}</Line>
            <Line font="serif" size={56} delay={0.55}>{plural(st.categoryCount, "category.", "categories.")}</Line>
          </div>
          <Sticker name="chart" size={56} style={{ left: 18, bottom: 70 }} motion="floatB" delay={1.2} />
          <Pop delay={1.3} style={{ alignSelf: "center", marginBottom: 40 }}>
            <Bubble tone="cream">Every Spend<br />Had A Plan</Bubble>
          </Pop>
        </div>
      );
    }

    case "top_categories":
      return (
        <div className={s.slide}>
          <Pop delay={1}><Pill>Where It Went</Pill></Pop>
          <Sticker name="trophy" size={60} style={{ right: 18, top: 96 }} />
          <div className={s.stack}>
            <Line font="serif" size={64} delay={0.1}>your top</Line>
            <Line font="sans" size={64} delay={0.25} hl="pink">{st.topCategories.length}</Line>
            <div className={s.topList}>
              {st.topCategories.map((c, i) => {
                const max = Math.max(1, ...st.topCategories.map((x) => x.planned));
                const pct = Math.max(12, Math.round((c.planned / max) * 100));
                return (
                  <div key={c.name} className={`${s.topRow} ${s.up}`} style={{ animationDelay: `${0.5 + i * 0.15}s` }}>
                    <span className={s.serif} style={{ fontSize: fz(48), width: 34, textAlign: "center" }}>{i + 1}</span>
                    <div className={s.topBody}>
                      <span className={`${s.serif6} ${s.topName}`}>{c.name}</span>
                      <div className={s.topMeter}>
                        <span className={s.topBar} style={{ width: `${pct}%`, animationDelay: `${0.8 + i * 0.15}s` }} />
                        <span className={`${s.topAmount} ${s.pop}`} style={{ animationDelay: `${1.1 + i * 0.15}s` }}>
                          {formatCurrency(c.planned, { code: st.currency })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <Sticker name="star" size={34} style={{ left: 16, bottom: 90 }} motion="twinkle" delay={1.3} />
        </div>
      );

    case "on_plan": {
      const run = st.bestRun && st.bestRun.len >= 2 ? st.bestRun : null;
      return (
        <div className={s.slide}>
          <Pop delay={1} style={{ alignSelf: "flex-start" }}><Pill>Staying On Budget</Pill></Pop>
          <Sticker name="target" size={54} style={{ left: 14, top: 170 }} />
          <Sticker name="calender" size={54} style={{ right: 14, top: 170 }} motion="floatB" delay={1.1} />
          <div className={s.stack}>
            <Line font="serif" size={170} delay={0.1} style={{ lineHeight: 0.74 }}><CountUp to={st.cyclesOnPlan} /></Line>
            <Line font="serif" size={50} delay={0.3} style={{ marginTop: 6 }}>out of {st.cyclesTotal}</Line>
            <Line font="sans" size={58} delay={0.45} hl="pink" style={{ marginTop: 6 }}>{plural(st.cyclesTotal, "month", "months")}</Line>
            <Line font="serif" size={58} delay={0.6}>on plan.</Line>
          </div>
          {run && (
            <Pop delay={1.3} style={{ alignSelf: "center", marginBottom: 40 }}>
              <Bubble tone="cream">{run.len} In A Row,<br />{monthOf(run.start)} To {monthOf(run.end)}</Bubble>
            </Pop>
          )}
          <Sticker name="tick" size={36} style={{ left: 26, bottom: 50 }} motion="twinkle" delay={1.4} />
        </div>
      );
    }

    case "auto_logged": {
      const time = formatTimeSaved(st.smsLogged);
      return (
        <div className={s.slide}>
          <Pop delay={1}><Pill>On Autopilot</Pill></Pop>
          <Sticker name="flash" size={52} style={{ right: 20, top: 100 }} />
          <div className={s.stack}>
            <Line font="serif" size={fitSize(String(st.smsLogged), 150)} delay={0.1} style={{ lineHeight: 0.76 }}><CountUp to={st.smsLogged} /></Line>
            <Line font="sans" size={60} delay={0.3} hl="lime" style={{ marginTop: 8 }}>{plural(st.smsLogged, "spend", "spends")}</Line>
            <Line font="serif" size={56} delay={0.45}>logged for you.</Line>
          </div>
          {time && (
            <Pop delay={1.3} style={{ alignSelf: "center", marginBottom: 40 }}>
              <Bubble tone="yellow">{time} Of Typing<br />Saved</Bubble>
            </Pop>
          )}
          <Sticker name="clock" size={58} style={{ left: 16, bottom: 60 }} motion="floatB" delay={1.2} />
        </div>
      );
    }

    case "debt":
      return (
        <div className={s.slide}>
          <Pop delay={1}><Pill>Paying It Down</Pill></Pop>
          <Sticker name="rocket" size={58} style={{ right: 16, top: 100 }} />
          <div className={s.stack}>
            <Line font="serif" size={140} delay={0.1} style={{ lineHeight: 0.76 }}>{formatPct(st.debtClearedPct ?? 0)}</Line>
            <Line font="serif6" size={48} delay={0.3} style={{ marginTop: 10 }}>of your</Line>
            <Line font="sans" size={64} delay={0.4} hl="pink">debt</Line>
            <Line font="serif" size={62} delay={0.55}>cleared.</Line>
          </div>
          <Pop delay={1.3} style={{ alignSelf: "center", marginBottom: 40 }}>
            <Bubble tone="cream">Paid Down<br />In 2026</Bubble>
          </Pop>
          <Sticker name="tick" size={40} style={{ left: 22, bottom: 60 }} motion="twinkle" delay={1.4} />
        </div>
      );

    case "goals":
      return (
        <div className={s.slide}>
          <Pop delay={1}><Pill>Goals</Pill></Pop>
          <Sticker name="target" size={56} style={{ right: 16, top: 100 }} />
          <div className={s.stack}>
            <Line font="serif" size={170} delay={0.1} style={{ lineHeight: 0.74 }}><CountUp to={st.goalsReached} /></Line>
            <Line font="sans" size={64} delay={0.3} hl="lime" style={{ marginTop: 10 }}>{plural(st.goalsReached, "goal", "goals")}</Line>
            <Line font="serif" size={62} delay={0.45}>reached.</Line>
          </div>
          <Sticker name="trophy" size={60} style={{ left: 16, bottom: 70 }} motion="floatB" delay={1.2} />
          <Sticker name="star" size={34} style={{ right: 30, bottom: 90 }} motion="twinkle" delay={1.4} />
        </div>
      );

    case "net_worth": {
      const up = (st.netWorthChangePct ?? 0) >= 0;
      return (
        <div className={s.slide}>
          <Pop delay={1}><Pill>Net Worth</Pill></Pop>
          <Sticker name={up ? "chart" : "star"} size={56} style={{ right: 16, top: 100 }} />
          <div className={s.stack}>
            <Line font="serif" size={120} delay={0.1} style={{ lineHeight: 0.76 }}>{formatPct(st.netWorthChangePct ?? 0, true)}</Line>
            <Line font="sans" size={64} delay={0.3} hl={up ? "lime" : "pink"} style={{ marginTop: 10 }}>net worth</Line>
            <Line font="serif" size={62} delay={0.45}>{up ? "grew." : "dipped."}</Line>
          </div>
          <Pop delay={1.3} style={{ alignSelf: "center", marginBottom: 40 }}>
            <Bubble tone="cream">{up ? <>Since You Set<br />Things Up</> : <>Next Year&apos;s<br />Comeback</>}</Bubble>
          </Pop>
          {up && <Sticker name="rocket" size={52} style={{ left: 18, bottom: 64 }} motion="floatB" delay={1.2} />}
        </div>
      );
    }
  }
}
