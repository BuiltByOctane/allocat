"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export interface SmsStepProps {
  onAllow: () => void;
  onLater: () => void;
  busy: boolean;
}

/** Step 5 (Android app only): optional SMS tracking. This screen is the
 *  prominent disclosure - the OS prompt fires only after "Allow". */
export function SmsStep({ onAllow, onLater, busy }: SmsStepProps) {
  return (
    <>
      <div className="ob-hello">
        <span className="ob-hello-icon" aria-hidden="true">
          <Icon name="solar:chat-round-money-bold" />
        </span>
        <h1 className="ob-title">Track spends automatically</h1>
        <p className="ob-body">
          AlloCat can log spends from your bank and UPI <strong>transaction</strong> SMS, so you don&apos;t have to
          type them.
        </p>
        <ul className="list ob-facts">
          <li>
            <div className="row row--wrap">
              <span className="row-icon tone-green" aria-hidden="true">
                <Icon name="solar:smartphone-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Read on your phone</span>
                <span className="row-subtitle">The SMS text is never uploaded or shared.</span>
              </span>
            </div>
          </li>
          <li>
            <div className="row row--wrap">
              <span className="row-icon tone-blue" aria-hidden="true">
                <Icon name="solar:shield-check-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Only transactions</span>
                <span className="row-subtitle">OTPs and personal messages are ignored.</span>
              </span>
            </div>
          </li>
        </ul>
        <Link className="ob-link" href="/legal/privacy-policy">
          Read our privacy policy
        </Link>
      </div>
      <div className="ob-actions btn-stack">
        <button className="btn btn--primary" type="button" onClick={onAllow} disabled={busy} aria-busy={busy}>
          <span className="spinner" aria-hidden="true" />
          <span>{busy ? "Requesting…" : "Allow"}</span>
        </button>
        <button className="btn btn--plain" type="button" onClick={onLater} disabled={busy}>
          Not now
        </button>
      </div>
    </>
  );
}
