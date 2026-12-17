"use client";

import { useState } from "react";
import Link from "next/link";
import { Caption, NavBar, Page, PageHead, Row } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { APP_VERSION, FeedbackSheet } from "@/components/feedback/FeedbackSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useProfile } from "@/lib/hooks/useProfile";
import { useClaimFounding, useIsFoundingMember } from "@/lib/hooks/useFoundingMember";
import { FOUNDING_CONFIRMATION, claimErrorCopy } from "@/components/founding/copy";

const SUPPORT_MAILTO = "mailto:innovationsoctane@gmail.com?subject=AlloCat%20Support";

function formatSince(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function SupportPage() {
  const isMember = useIsFoundingMember();
  const { data: profile } = useProfile();
  const since = formatSince(profile?.founding_member_since ?? null);
  const haptic = useHaptic();
  const flags = useAppFlags();
  const { state, claim } = useClaimFounding("support");
  const error = claimErrorCopy(state);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const onClaim = () => {
    haptic.light();
    void claim();
  };

  const offerOpen = flags.founding_offer_open && state !== "closed";

  return (
    <Page className="support">
      <NavBar backHref="/profile" />
      <PageHead title="Why AlloCat is free" subtitle="The whole story, honestly" />

      <section className="section support-intro">
        <article className="card card--hero paw-watermark support-story" aria-labelledby="story-title">
          <span className="row-icon tone-pink support-story-icon" aria-hidden="true">
            <Icon name="solar:heart-bold" />
          </span>
          <h2 className="section-title support-story-title" id="story-title">
            Everything in AlloCat is free today. All of it.
          </h2>
          <p className="card-text">
            No locked features, no &ldquo;upgrade to continue&rdquo;. I built AlloCat because I wanted a money app
            that didn&apos;t nag me. What you use now stays free — Premium, when it comes, adds new things on top
            instead of taking anything away.
          </p>
        </article>

        <article className="card support-card" aria-labelledby="honest-title">
          <div className="support-card-row">
            <span className="row-icon tone-green" aria-hidden="true">
              <Icon name="solar:shield-check-bold" />
            </span>
            <div className="support-card-body">
              <h2 className="card-title" id="honest-title">
                And it stays free the honest way
              </h2>
              <p className="card-text">
                No ads. Your data is never sold or shared. Bank SMS is read on your device and only the extracted
                amount and merchant ever leave it. There is no version of AlloCat where that changes.
              </p>
              <Link className="support-link" href="/legal/privacy-policy">
                Read the privacy policy
                <Icon name="solar:alt-arrow-right-linear" />
              </Link>
            </div>
          </div>
        </article>
      </section>

      <section className="section">
        <Caption>What it costs to run</Caption>
        <ul className="list support-costs">
          <Row
            icon="solar:server-square-bold"
            tone="gray"
            title="Servers & database"
            subtitle="Hosting, sync and backups for every account."
          />
          <Row
            icon="solar:magic-stick-3-bold"
            tone="purple"
            title="AlloCat AI"
            subtitle="Every chat message costs real money to run."
          />
          <Row
            icon="solar:shop-2-bold"
            tone="green"
            title="Play Store & domain"
            subtitle="Developer account, signing, the allocat.xyz name."
          />
        </ul>
      </section>

      <section className="section">
        <Caption>Premium is coming</Caption>
        {isMember || state === "claimed" ? (
          <article className="card founding-member" aria-labelledby="member-title">
            <span className="crown-badge" aria-hidden="true">
              <Icon name="solar:crown-bold" />
            </span>
            <h2 className="section-title founding-member-title" id="member-title">
              You&apos;re a founding member
            </h2>
            <p className="card-text">
              {state === "claimed"
                ? FOUNDING_CONFIRMATION
                : `${since ? `Claimed ${since}. ` : ""}We'll let you know as soon as Premium launches — your founding-member pricing is locked.`}
            </p>
          </article>
        ) : (
          <article className="card support-card founding" aria-labelledby="founding-title">
            <div className="support-card-row">
              <span className="row-icon tone-orange" aria-hidden="true">
                <Icon name="solar:crown-bold" />
              </span>
              <div className="support-card-body">
                <h2 className="card-title" id="founding-title">
                  Exclusive founding-member pricing
                </h2>
                <p className="card-text">
                  Keeping AlloCat running costs real money, so a Premium tier will arrive eventually. Early users get
                  exclusive founding-member pricing on it. Claiming is free, costs nothing now and changes nothing in
                  your app — we&apos;ll just tell you when it&apos;s live.
                </p>
              </div>
            </div>
            {offerOpen ? (
              <button
                type="button"
                className="btn btn--primary support-cta"
                onClick={onClaim}
                disabled={state === "claiming"}
                aria-busy={state === "claiming" || undefined}
              >
                {state === "claiming" ? "Claiming…" : "Claim my founding spot"}
              </button>
            ) : (
              <p className="section-footer support-closed">Founding spots are closed.</p>
            )}
            {error && state !== "closed" && (
              <p className="section-footer support-claim-error" role="alert">
                {error}
              </p>
            )}
          </article>
        )}
      </section>

      <section className="section">
        <Caption>Get in touch</Caption>
        <ul className="list support-contact">
          <Row
            icon="solar:chat-square-like-bold"
            tone="blue"
            title="Send feedback / Report a bug"
            subtitle="Tell us what to fix or build next"
            onClick={() => {
              haptic.light();
              setFeedbackOpen(true);
            }}
            chevron
          />
          <li>
            <a className="row" href={SUPPORT_MAILTO}>
              <span className="row-icon tone-mint" aria-hidden="true">
                <Icon name="solar:letter-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Email us directly</span>
                <span className="row-subtitle">innovationsoctane@gmail.com</span>
              </span>
              <Icon name="solar:arrow-right-up-linear" className="row-chevron" />
            </a>
          </li>
        </ul>
        <p className="section-footer support-footer">
          <span>AlloCat v{APP_VERSION}</span>
          <a href="https://octane.team" target="_blank" rel="noopener noreferrer">
            octane.team
          </a>
        </p>
      </section>

      <FeedbackSheet isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </Page>
  );
}
