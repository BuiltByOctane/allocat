"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { AnimatedNumber } from "./AnimatedNumber";
import { OnboardingCard } from "./OnboardingCard";
import { BrandMark } from "@/components/brand/Brand";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";

export interface TeachingSlide {
  key: string;
  /** Accessible name of the slide. */
  label: string;
  eyebrow: string;
  icon: SolarIconName;
  title: ReactNode;
  body: ReactNode;
  visual: ReactNode;
}

// ─── Mini feature previews (sample figures, shown in the user's currency) ──

function WelcomeVisual() {
  return (
    <div className="ob-welcome">
      <span className="ob-ring ob-ring--pulse" aria-hidden="true" />
      <span className="ob-ring ob-ring--outer" aria-hidden="true" />
      <span className="ob-ring ob-ring--inner" aria-hidden="true" />
      <span className="ob-welcome-tile">
        <BrandMark />
      </span>
    </div>
  );
}

const SEGMENTS = 24;
const FILLED = 16; // ~66% spent

function BudgetVisual() {
  const fmt = useFormatCurrency();
  return (
    <div className="card ob-frame">
      <div className="ob-frame-top">
        <span className="card-label">Budget left</span>
        <span className="card-label">June</span>
      </div>
      <p className="figure ob-figure">
        <CurrencySymbol className="ob-figure-symbol" />
        <AnimatedNumber value={12400} />
      </p>
      <div className="ob-segments" aria-hidden="true">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            className={i < FILLED ? "is-filled" : undefined}
            style={{ "--i": i } as CSSProperties}
          />
        ))}
      </div>
      <div className="ob-frame-range">
        <span>{fmt(24600)} spent</span>
        <span>{fmt(37000)} budget</span>
      </div>
    </div>
  );
}

function GrowVisual() {
  const gradientId = `ob-spark-fill-${useId().replace(/:/g, "")}`;
  return (
    <div className="card ob-frame">
      <div className="ob-frame-top">
        <span className="card-label">Net worth</span>
        <span className="chip chip--positive">
          <Icon name="solar:arrow-right-up-linear" />
          +4.2%
        </span>
      </div>
      <p className="figure ob-figure">
        <CurrencySymbol className="ob-figure-symbol" />
        <AnimatedNumber value={320000} />
      </p>
      <svg className="ob-spark" viewBox="0 0 240 72" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--brand)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          className="ob-spark-area"
          d="M4 60 L40 54 L76 56 L112 40 L148 45 L184 22 L236 8 L236 72 L4 72 Z"
          fill={`url(#${gradientId})`}
        />
        <path
          className="ob-spark-line"
          d="M4 60 L40 54 L76 56 L112 40 L148 45 L184 22 L236 8"
          pathLength={1}
          stroke="var(--brand)"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="ob-spark-dot" cx={236} cy={8} r={3.5} fill="var(--brand)" />
      </svg>
    </div>
  );
}

function SmsVisual() {
  const fmt = useFormatCurrency();
  return (
    <div className="ob-sms">
      <div className="ob-bubble">
        <span className="ob-bubble-meta">
          <Icon name="solar:chat-square-bold" />
          HDFC Bank · now
        </span>
        <p>
          Rs.450.00 debited at <strong>SWIGGY</strong> on 06-Jun. UPI Ref 4521…
        </p>
      </div>
      <span className="ob-sms-arrow" aria-hidden="true">
        <Icon name="solar:arrow-down-linear" />
      </span>
      <div className="list ob-logged">
        <div className="row">
          <span className="row-icon row-icon--tint" aria-hidden="true">
            <Icon name="solar:donut-bold" />
          </span>
          <span className="row-body">
            <span className="row-title row-title--strong">Dining Out · {fmt(450)}</span>
            <span className="row-subtitle text-positive">Auto-logged</span>
          </span>
          <Icon name="solar:check-circle-bold" className="ob-logged-check" />
        </div>
      </div>
    </div>
  );
}

function AiVisual() {
  const fmt = useFormatCurrency();
  return (
    <div className="ob-chat">
      <p className="ob-chat-msg ob-chat-msg--me">Can I afford dinner out this week?</p>
      <p className="ob-chat-msg ob-chat-msg--cat">
        <span className="ob-chat-avatar" aria-hidden="true">
          <BrandMark title="" />
        </span>
        <span>You&apos;ve got {fmt(2800)} left in Wants - enjoy it.</span>
      </p>
    </div>
  );
}

// ─── Slide definitions ──────────────────────────────────────────────────────

export const TEACHING_SLIDES: TeachingSlide[] = [
  {
    key: "welcome",
    label: "Welcome",
    eyebrow: "AlloCat",
    icon: "solar:cat-bold",
    title: (
      <>
        Money, the
        <br />
        calm way.
      </>
    ),
    body: "Personal finance that feels as calm and intentional as a cat choosing its sunny spot. In the next minute you'll see what AlloCat does - then we'll build your first budget together. No forms, promise.",
    visual: <WelcomeVisual />,
  },
  {
    key: "budget",
    label: "Budget",
    eyebrow: "Budget",
    icon: "solar:wallet-bold",
    title: (
      <>
        One number to check,
        <br />
        not ten.
      </>
    ),
    body: "“Can I spend this?” gets a yes or no at a glance. AlloCat warns you before you overspend - never after.",
    visual: <BudgetVisual />,
  },
  {
    key: "grow",
    label: "Net worth, debt and goals",
    eyebrow: "Net worth · debt · goals",
    icon: "solar:graph-up-bold",
    title: (
      <>
        Watch your
        <br />
        worth grow.
      </>
    ),
    body: "Assets minus debts, in one line. Pay down loans, hit savings goals, and see the trend climb month over month.",
    visual: <GrowVisual />,
  },
  {
    key: "sms",
    label: "Auto-tracking",
    eyebrow: "Auto-tracking · Android",
    icon: "solar:inbox-in-bold",
    title: (
      <>
        Spends log
        <br />
        themselves.
      </>
    ),
    body: "Bank SMS becomes a logged spend, on your phone, automatically. The raw message never leaves your device.",
    visual: <SmsVisual />,
  },
  {
    key: "ai",
    label: "Ask AlloCat",
    eyebrow: "Ask AlloCat",
    icon: "solar:magic-stick-3-bold",
    title: (
      <>
        A cat that knows
        <br />
        your money.
      </>
    ),
    body: "Ask anything about your budget, debts or goals. AlloCat answers from your real numbers - helpful and calm, never preachy.",
    visual: <AiVisual />,
  },
];

// ─── Quiz invite slide (final tour slide) ──────────────────────────────────

/** Content for the tour's final slide: sells the upcoming quiz. Its two CTAs
 *  live in the deck footer (QuizInviteActions), wired by app/onboarding/page.tsx
 *  to the tour/quiz mode switch. */
export function QuizInviteCard() {
  return (
    <OnboardingCard
      eyebrow="Your budget"
      icon="solar:magic-stick-3-bold"
      visual={
        <div className="ob-fan" aria-hidden="true">
          <span className="ob-fan-card">
            <span className="ob-fan-emoji">🧾</span>Big bills first
          </span>
          <span className="ob-fan-card">
            <span className="ob-fan-emoji">🛒</span>Groceries
          </span>
          <span className="ob-fan-card is-on">
            <span className="ob-fan-emoji">✈️</span>A trip I&apos;ve been putting off
          </span>
        </div>
      }
      title={
        <>
          Tell us about
          <br />
          your month.
        </>
      }
      body="A few quick taps about how you live and spend - we'll do the math and hand you a working budget."
      footer={
        <ul className="ob-tags" aria-label="About the quiz">
          <li className="chip">
            <Icon name="solar:hand-shake-linear" />
            No typing
          </li>
          <li className="chip">
            <Icon name="solar:stopwatch-linear" />
            ~60 sec
          </li>
          <li className="chip">
            <Icon name="solar:pen-2-linear" />
            Editable later
          </li>
        </ul>
      }
    />
  );
}

export function QuizInviteActions({
  onBuildBudget,
  onSkip,
  skipping,
}: {
  onBuildBudget: () => void;
  onSkip: () => void;
  /** True while "I'll explore first" is marking the profile onboarded. */
  skipping: boolean;
}) {
  return (
    <>
      <button className="btn btn--primary" type="button" onClick={onBuildBudget} disabled={skipping}>
        Build my budget
      </button>
      <button
        className="btn btn--plain"
        type="button"
        onClick={onSkip}
        disabled={skipping}
        aria-busy={skipping}
      >
        <span className="spinner" aria-hidden="true" />
        <span className="btn-hide-busy">I&apos;ll explore first</span>
      </button>
    </>
  );
}
