"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { track } from "@/lib/analytics/client";
import { addDays, toISODate } from "@/lib/budget/period";
import { resolvePeriodIDB } from "@/lib/budget/periodIDB";
import { LAST_QUESTION, composeSeed, type PlanQuestion, type PlanTarget } from "@/lib/ai/planner/questions";
import { ChatGreeting, ChatHeader, NewChatButton, PromptCards, useFirstName } from "../ChatChrome";
import { PremiumSheet } from "../premium/PremiumSheet";
import { loadSnapshot } from "../planner/useApplyCard";
import { pendingQueue } from "../planner/chatStore";
import { summarizePending } from "../planner/pending";
import { planTargets, sameTarget } from "./planTargets";

type Phase =
  | { step: "target" }
  | { step: "loading" }
  | { step: "error"; text: string; retry: boolean }
  | { step: "ask"; index: number };

const FAILED = "Couldn't get your questions. Try again.";

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Budget planning interview: pick the cycle, answer 4 to 6 questions the AI
 * wrote from your budget, then one fixed last question. "Make my plan" hands
 * the answers to the Planner (`onDone`) with the plan token, so the plan
 * costs no extra free try. Answers live only here; leaving drops them.
 * Spec: docs/superpowers/specs/2026-12-21-budget-planning-interview-design.md.
 */
export default function PlanInterview({
  onBack,
  onNew,
  onDone,
}: {
  onBack(): void;
  /** Drops the answers and starts the interview over. */
  onNew?(): void;
  onDone(seed: string, planToken: string): void;
}) {
  const haptic = useHaptic();
  const firstName = useFirstName();
  const [targets, setTargets] = useState<PlanTarget[] | null>(null);
  const [target, setTarget] = useState<PlanTarget | null>(null);
  const [phase, setPhase] = useState<Phase>({ step: "target" });
  const [questions, setQuestions] = useState<PlanQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [premiumOpen, setPremiumOpen] = useState(false);
  const token = useRef<string | null>(null);
  const started = useRef(false);
  const finished = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const today = toISODate(new Date());
      const current = await resolvePeriodIDB(today);
      const next = await resolvePeriodIDB(addDays(current.end, 1));
      const snap = await loadSnapshot();
      if (cancelled) return;
      setTargets(
        planTargets(snap, {
          current: { start: current.start, end: current.end },
          next: { start: next.start, end: next.end },
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      if (started.current && !finished.current) track("plan_interview_abandoned");
    },
    [],
  );

  const fetchQuestions = async (t: PlanTarget) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setPhase({ step: "error", text: "Needs a connection.", retry: true });
      return;
    }
    setPhase({ step: "loading" });
    try {
      const pending = summarizePending(await pendingQueue());
      const res = await fetch("/api/ai/plan/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...t, today: toISODate(new Date()), pending, token: token.current }),
      });
      const json = (await res.json().catch(() => null)) as { token?: string; questions?: PlanQuestion[] } | null;
      if (json?.token) token.current = json.token;
      if (res.status === 402) {
        setPhase({ step: "target" });
        setPremiumOpen(true);
        return;
      }
      if (res.status === 429) return setPhase({ step: "error", text: "Give it a minute.", retry: true });
      if (res.status === 403) return setPhase({ step: "error", text: "Budget planning is switched off for now.", retry: false });
      if (!res.ok || !json?.questions?.length) return setPhase({ step: "error", text: FAILED, retry: true });
      setQuestions(json.questions);
      setAnswers({});
      started.current = true;
      track("plan_interview_started");
      setPhase({ step: "ask", index: 0 });
    } catch {
      setPhase({ step: "error", text: FAILED, retry: true });
    }
  };

  const steps = [...questions, LAST_QUESTION];

  const answer = (index: number, value: string | null) => {
    const q = steps[index];
    const next = { ...answers, [q.id]: value };
    setAnswers(next);
    if (index < steps.length - 1) {
      setPhase({ step: "ask", index: index + 1 });
      return;
    }
    if (!target || !token.current) return;
    finished.current = true;
    track("plan_interview_finished");
    haptic.success();
    onDone(
      composeSeed(
        target,
        steps,
        steps.map((s) => ({ questionId: s.id, value: next[s.id] ?? null })),
      ),
      token.current,
    );
  };

  return (
    <div className="chat-screen is-plan" data-no-ptr>
      <ChatHeader
        onBack={onBack}
        action={
          onNew && phase.step !== "target" ? (
            <NewChatButton
              label="Start over"
              disabled={phase.step === "loading"}
              onClick={() => {
                haptic.light();
                onNew();
              }}
            />
          ) : null
        }
      />

      <div className="chat-body plan-body">
        {phase.step === "target" ? (
          <div className="chat-empty">
            <ChatGreeting name={firstName}>Which budget should we plan?</ChatGreeting>
            {targets ? (
              <PromptCards
                label="Budget to plan"
                items={targets.map((t) => ({
                  id: `plan-target-${t.offset}`,
                  icon: t.offset === 0 ? <Icon name="solar:calendar-bold" /> : <Icon name="solar:calendar-add-bold" />,
                  tone: t.offset === 0 ? "tone-blue" : "tone-green",
                  title: t.offset === 0 ? "This cycle" : "Next cycle",
                  text: `${t.fresh ? "Fresh plan" : "Adjust your plan"} · ${dayLabel(t.start)} to ${dayLabel(t.end)}`,
                  onClick: () => {
                    haptic.light();
                    // Back to step 0 and the same pick: keep the questions and answers already here.
                    if (sameTarget(target, t) && questions.length) {
                      setPhase({ step: "ask", index: 0 });
                      return;
                    }
                    setTarget(t);
                    void fetchQuestions(t);
                  },
                }))}
              />
            ) : null}
          </div>
        ) : phase.step === "loading" ? (
          <div className="plan-loading" role="status">
            <span className="chat-typing" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>Reading your budget…</span>
          </div>
        ) : phase.step === "error" ? (
          <div className="plan-loading" role="alert">
            <p>{phase.text}</p>
            {phase.retry && target ? (
              <button type="button" className="btn btn--sm btn--tinted" onClick={() => void fetchQuestions(target)}>
                Try again
              </button>
            ) : null}
          </div>
        ) : (
          <QuestionStep
            key={steps[phase.index].id}
            question={steps[phase.index]}
            progress={`${phase.index + 1} of ${steps.length}`}
            initial={answers[steps[phase.index].id] ?? null}
            last={phase.index === steps.length - 1}
            onBack={() => (phase.index === 0 ? setPhase({ step: "target" }) : setPhase({ step: "ask", index: phase.index - 1 }))}
            onAnswer={(value) => answer(phase.index, value)}
          />
        )}
      </div>
      <PremiumSheet open={premiumOpen} onOpenChange={setPremiumOpen} />
    </div>
  );
}

const OTHER = "__other__";
/** Long enough to see the tapped option light up before the next question. */
const ADVANCE_MS = 220;

function QuestionStep({
  question,
  progress,
  initial,
  last,
  onBack,
  onAnswer,
}: {
  question: PlanQuestion;
  progress: string;
  initial: string | null;
  last: boolean;
  onBack(): void;
  onAnswer(value: string | null): void;
}) {
  const haptic = useHaptic();
  const fromOptions = initial !== null && question.options.includes(initial);
  const [pick, setPick] = useState<string | null>(
    question.kind !== "choice" || initial === null ? null : fromOptions ? initial : OTHER,
  );
  const [text, setText] = useState(question.kind === "choice" ? (fromOptions ? "" : (initial ?? "")) : (initial ?? ""));

  /** A tap already scheduled the move to the next question; a second tap must not skip one. */
  const advancing = useRef(false);
  const value = question.kind === "choice" ? (pick === OTHER ? text.trim() : pick) : text.trim();
  const ready = last || !!value;

  return (
    <form
      className="plan-step"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onAnswer(value || null);
      }}
    >
      <div className="plan-step-main">
        <p className="plan-progress">{progress}</p>
        <h2 className="plan-question">{question.text}</h2>

        {question.kind === "choice" ? (
          <div className="plan-options" role="group" aria-label={question.text}>
            {[...question.options, ...(question.allowOther ? [OTHER] : [])].map((o) => (
              <button
                key={o}
                type="button"
                className="card plan-option"
                aria-pressed={pick === o}
                onClick={() => {
                  haptic.selection();
                  setPick(o);
                  // One tap answers a single-choice question; "Other" waits for typing.
                  if (o !== OTHER && !advancing.current) {
                    advancing.current = true;
                    window.setTimeout(() => onAnswer(o), ADVANCE_MS);
                  }
                }}
              >
                {o === OTHER ? "Other…" : o}
              </button>
            ))}
            {pick === OTHER ? (
              <label className="field">
                <span className="field-label">Your answer</span>
                <input
                  className="field-input"
                  maxLength={200}
                  autoComplete="off"
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
            ) : null}
          </div>
        ) : question.kind === "amount" ? (
          <AmountField label="Amount" value={text} onChange={setText} autoFocus />
        ) : (
          <label className="field">
            <span className="field-label">{last ? "Optional" : "Your answer"}</span>
            <textarea
              className="field-input plan-textarea"
              rows={3}
              maxLength={200}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        )}
      </div>

      <div className="plan-footer">
        <button type="button" className="plan-footer-icon is-back" aria-label="Back" onClick={onBack}>
          <Icon name="solar:alt-arrow-left-linear" />
        </button>
        {!last ? (
          <button type="button" className="plan-footer-icon" aria-label="Skip" onClick={() => onAnswer(null)}>
            <Icon name="solar:skip-next-linear" />
          </button>
        ) : null}
        <button type="submit" className="btn btn--primary plan-footer-next" disabled={!ready}>
          {last ? "Make my plan" : "Next"}
        </button>
      </div>
    </form>
  );
}
