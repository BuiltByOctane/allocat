"use client";

import { useState } from "react";
import Link from "next/link";
import { Callout, Caption, List, Meter, Row } from "@/components/kit";
import type { PremiumState } from "@/lib/ai/access";
import type { PackOffer, PlanOffer } from "@/lib/premium/offers";
import { CREDIT_COST, DAILY_CREDITS, MONTHLY_CREDITS, type CreditState, type PremiumPlan } from "@/lib/premium/plans";
import type { PurchaseMessage } from "./useBilling";

/** What the Premium sheet shows. Display only: the data comes from PremiumSheet. */

const PLAN_NAME: Record<PremiumPlan, string> = { monthly: "Monthly", yearly: "Yearly" };

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long" });

export function PremiumBenefits() {
  return (
    <List className="premium-list">
      <Row icon="solar:chat-round-dots-bold" tone="blue" title="Chat and budget planning" subtitle="Ask about your money, change your budget by talking" />
      <Row icon="solar:microphone-bold" tone="pink" title="Voice log" subtitle="Say what you spent, in any language" />
      <Row icon="solar:bill-list-bold" tone="orange" title="Bill and statement log" subtitle="Snap a bill or upload a statement" />
      <Row wrap icon="solar:stars-bold" tone="green" title={`${MONTHLY_CREDITS} AI credits a month`} subtitle={`About ${Math.floor(MONTHLY_CREDITS / CREDIT_COST.chat)} chat messages or ${MONTHLY_CREDITS} voice logs, up to ${DAILY_CREDITS} credits a day`} />
    </List>
  );
}

function Message({ message }: { message: PurchaseMessage | null }) {
  if (!message) return null;
  return (
    <Callout
      tone={message.tone === "error" ? "danger" : undefined}
      icon={message.tone === "error" ? "solar:danger-triangle-bold" : "solar:check-circle-bold"}
    >
      <span role={message.tone === "error" ? "alert" : "status"}>{message.text}</span>
    </Callout>
  );
}

export function PlanPanel({
  offers,
  founder,
  busy,
  message,
  onBuy,
  onRestore,
}: {
  /** undefined while Play loads the prices. */
  offers: PlanOffer[] | undefined;
  founder: boolean;
  busy: string | null;
  message: PurchaseMessage | null;
  onBuy(offer: PlanOffer): void;
  onRestore(): void;
}) {
  const [plan, setPlan] = useState<PremiumPlan>("yearly");
  const picked = offers?.find((o) => o.plan === plan) ?? offers?.[0];
  return (
    <>
      <PremiumBenefits />
      {founder ? (
        <Callout icon="solar:crown-bold">
          <b>Founding member price.</b> Half off for your first year.
        </Callout>
      ) : null}
      <div className="premium-plans" role="radiogroup" aria-label="Plan">
        {offers
          ? offers.map((o) => (
              <label key={o.plan} className="premium-plan">
                <input
                  type="radio"
                  name="premium-plan"
                  className="visually-hidden"
                  checked={picked?.plan === o.plan}
                  disabled={!!busy}
                  onChange={() => setPlan(o.plan)}
                />
                <span className="premium-plan-name">{PLAN_NAME[o.plan]}</span>
                <span className="premium-plan-price">
                  {o.was ? (
                    <>
                      <span className="visually-hidden">Regular price </span>
                      <s className="premium-plan-was">{o.was}</s>
                      <span className="visually-hidden">, your price </span>
                    </>
                  ) : null}
                  {o.price}
                </span>
                <span className="premium-plan-terms">{o.intro ? `${o.intro}, then ${o.regular}` : o.plan === "yearly" ? "a year" : "a month"}</span>
              </label>
            ))
          : [0, 1].map((i) => <span key={i} className="premium-plan premium-plan--loading" aria-hidden />)}
      </div>
      <Message message={message} />
      <div className="sheet-actions">
        <button type="button" className="btn btn--primary" disabled={!picked || !!busy} onClick={() => picked && onBuy(picked)}>
          {busy && busy !== "restore" ? "Opening Google Play…" : "Get Premium"}
        </button>
        <button type="button" className="btn btn--plain" disabled={!!busy} onClick={onRestore}>
          {busy === "restore" ? "Checking…" : "Restore purchase"}
        </button>
      </div>
      <p className="premium-note">
        {picked ? `Renews at ${picked.regular} until you cancel. ` : ""}Cancel any time in Google Play. Budgets, SMS
        tracking and everything else stay free.{" "}
        <Link href="/legal/terms#premium">Terms</Link> · <Link href="/legal/privacy-policy#payments">Privacy</Link>
      </p>
    </>
  );
}

export type PacksView =
  | { show: "no" | "web" | "update" }
  | { show: "failed"; retry(): void }
  | { show: "yes"; items: PackOffer[] | undefined };

export function CreditsPanel({
  credits,
  subscription,
  manageUrl,
  packs,
  busy,
  message,
  onBuy,
}: {
  credits: CreditState;
  subscription: PremiumState["subscription"];
  manageUrl: string;
  packs: PacksView;
  busy: string | null;
  message: PurchaseMessage | null;
  onBuy(pack: PackOffer): void;
}) {
  return (
    <>
      {credits.monthlyLeft + credits.pack === 0 ? (
        <Callout tone="warning" icon="solar:danger-triangle-bold">
          Your credits are used up. New ones arrive on {day(credits.resetsAt)}.
        </Callout>
      ) : credits.dailyLeft + credits.pack === 0 ? (
        <Callout tone="warning" icon="solar:danger-triangle-bold">
          That&apos;s today&apos;s credits used. You can use more tomorrow.
        </Callout>
      ) : null}
      <div className="card premium-credits">
        <p className="premium-credits-left">
          <b>{credits.monthlyLeft}</b> of {MONTHLY_CREDITS} credits left
        </p>
        <Meter large value={credits.monthlyLeft / MONTHLY_CREDITS} label="Credits left this month" />
        <p className="premium-note">
          {credits.dailyLeft} left to use today. Resets on {day(credits.resetsAt)}.
        </p>
      </div>
      <Message message={message} />

      {packs.show === "no" && credits.pack === 0 ? null : (
        <>
          <Caption>Extra credits</Caption>
          <List>
            {credits.pack > 0 ? (
              <Row icon="solar:stars-bold" tone="green" title="Extra credits left" subtitle="Used after your monthly or daily ones" value={credits.pack} />
            ) : null}
            {packs.show === "yes"
              ? (packs.items ?? []).map((p) => (
                  <li key={p.id}>
                    <div className="row">
                      <span className="row-body">
                        <span className="row-title">{p.credits} credits</span>
                        <span className="row-subtitle">No monthly reset, no daily limit</span>
                      </span>
                      <button
                        type="button"
                        className="btn btn--tinted btn--sm"
                        disabled={!!busy}
                        aria-label={`Buy ${p.credits} credits for ${p.price}`}
                        onClick={() => onBuy(p)}
                      >
                        {busy === p.id ? "Opening…" : p.price}
                      </button>
                    </div>
                  </li>
                ))
              : null}
            {packs.show === "yes" && !packs.items ? <Row title="Loading prices…" /> : null}
            {packs.show === "failed" ? (
              <Row title="Couldn't load prices" subtitle="Tap to try again" onClick={packs.retry} />
            ) : null}
            {packs.show === "web" ? <Row wrap title="Buy extra credits in the AlloCat Android app" /> : null}
            {packs.show === "update" ? <Row wrap title="Update AlloCat to buy extra credits" /> : null}
          </List>
        </>
      )}

      <Caption>What things use</Caption>
      <List>
        <Row title="Voice log" value={cost(CREDIT_COST.voice)} />
        <Row title="Bill" value={cost(CREDIT_COST.bill)} />
        <Row title="Chat message" value={cost(CREDIT_COST.chat)} />
        <Row title="Budget planning" value={cost(CREDIT_COST.plan)} />
        <Row title="Bank statement" value={cost(CREDIT_COST.statement)} />
      </List>

      {subscription ? (
        <>
          <p className="premium-note">
            {PLAN_NAME[subscription.plan]} plan, {subscription.willRenew ? "renews" : "ends"} on {day(subscription.expiresAt)}.
            {credits.pack > 0 ? " Extra credits are kept if Premium ends and work again when you're back." : ""}
          </p>
          <div className="sheet-actions">
            <a className="btn btn--gray" href={manageUrl} target="_blank" rel="noopener noreferrer">
              Manage in Google Play
            </a>
          </div>
        </>
      ) : null}
    </>
  );
}

const cost = (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`;
