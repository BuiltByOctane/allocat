"use client";

import { useState } from "react";
import { Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { submitFeedback } from "@/lib/actions/feedback";
import { track } from "@/lib/analytics/client";

const REQUESTED_KEY = "allocat:premium-requested";

/**
 * AI Premium sheet: what Premium includes and, while there is no billing,
 * "Request access" (a feedback row the admin sees in the support inbox).
 * Spec: docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md.
 */
export function PremiumSheet({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  // Sheet content renders only when open (client side), so reading storage here is safe.
  const [requested, setRequested] = useState(
    () => typeof window !== "undefined" && localStorage.getItem(REQUESTED_KEY) === "1",
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = async () => {
    setSending(true);
    setError(null);
    const res = await submitFeedback({ kind: "feature", message: "Premium access request" }).catch(() => ({
      error: "Couldn't send that. Try again.",
    }));
    setSending(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    localStorage.setItem(REQUESTED_KEY, "1");
    setRequested(true);
    track("premium_requested");
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="AlloCat Premium"
      description="Premium is invite-only while we test it."
      actions={
        <button type="button" className="btn btn--primary" disabled={requested || sending} onClick={() => void request()}>
          {requested ? "Requested" : sending ? "Sending…" : "Request access"}
        </button>
      }
    >
      <ul className="list premium-list">
        <li>
          <div className="row">
            <span className="row-icon tone-blue">
              <Icon name="solar:chat-round-dots-bold" />
            </span>
            <span className="row-body">
              <span className="row-title">Planner chat</span>
              <span className="row-subtitle">Ask about your money and change your budget by talking</span>
            </span>
          </div>
        </li>
        <li>
          <div className="row">
            <span className="row-icon tone-pink">
              <Icon name="solar:microphone-bold" />
            </span>
            <span className="row-body">
              <span className="row-title">Voice log</span>
              <span className="row-subtitle">Say what you spent, in any language</span>
            </span>
          </div>
        </li>
        <li>
          <div className="row">
            <span className="row-icon tone-orange">
              <Icon name="solar:bill-list-bold" />
            </span>
            <span className="row-body">
              <span className="row-title">Bill and statement log</span>
              <span className="row-subtitle">Snap a bill or upload a statement</span>
            </span>
          </div>
        </li>
        <li>
          <div className="row">
            <span className="row-icon tone-green">
              <Icon name="solar:stars-bold" />
            </span>
            <span className="row-body">
              <span className="row-title">More coming</span>
              <span className="row-subtitle">Month reviews, what-ifs and more</span>
            </span>
          </div>
        </li>
      </ul>
      {error ? (
        <p className="premium-error" role="alert">
          {error}
        </p>
      ) : null}
    </Sheet>
  );
}
