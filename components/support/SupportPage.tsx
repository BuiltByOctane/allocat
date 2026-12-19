"use client";

import { useState } from "react";
import { Caption, NavBar, Page, PageHead, Row } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { APP_VERSION, FeedbackSheet } from "@/components/feedback/FeedbackSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";

const SUPPORT_MAILTO = "mailto:innovationsoctane@gmail.com?subject=AlloCat%20Support";

export default function SupportPage() {
  const haptic = useHaptic();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <Page className="support">
      <NavBar backHref="/profile" />
      <PageHead title="Support" subtitle="Help and feedback" />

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
