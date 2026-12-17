"use client";

import { useState } from "react";
import { Drawer } from "vaul";
import { Capacitor } from "@capacitor/core";
import { Segmented } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { submitFeedback, type FeedbackKind } from "@/lib/actions/feedback";

export interface FeedbackSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional starting kind (e.g. open straight into "bug"). */
  initialKind?: FeedbackKind;
}

/** App version shown in the Profile footer and sent with feedback. */
export const APP_VERSION = "2.0.0";
const MAX_LEN = 2000;

const PLACEHOLDERS: Record<FeedbackKind, string> = {
  bug: "What went wrong? Steps to reproduce help a lot.",
  feature: "What would you love AlloCat to do?",
  feedback: "Tell us what you think - the good and the bad.",
};

export function FeedbackSheet({ isOpen, onClose, initialKind = "feedback" }: FeedbackSheetProps) {
  return (
    <Drawer.Root repositionInputs={false} open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content className="sheet feedback-sheet" aria-describedby={undefined}>
          <div className="sheet-handle" aria-hidden />
          {/* Keyed on isOpen so all transient state (kind/message/success) resets
              cleanly each time the sheet reopens — no setState-in-effect needed. */}
          {isOpen && <FeedbackBody key={String(isOpen)} initialKind={initialKind} onClose={onClose} />}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function FeedbackBody({ initialKind, onClose }: { initialKind: FeedbackKind; onClose: () => void }) {
  const haptic = useHaptic();
  const [kind, setKind] = useState<FeedbackKind>(initialKind);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = message.trim().length > 0 && !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    haptic.medium();
    setSubmitting(true);
    setError(null);
    const res = await submitFeedback({
      kind,
      message: message.trim(),
      appVersion: APP_VERSION,
      platform: Capacitor.getPlatform(),
    });
    if ("error" in res) {
      haptic.error();
      setError(res.error);
      setSubmitting(false);
      return;
    }
    haptic.success();
    setDone(true);
    // Let the success state breathe, then close.
    setTimeout(() => onClose(), 1100);
  }

  if (done) {
    return (
      <div className="feedback-done">
        <span className="empty-icon feedback-done-icon" aria-hidden>
          <Icon name="solar:check-circle-bold" />
        </span>
        <Drawer.Title className="section-title feedback-done-title">Thank you!</Drawer.Title>
        <p className="sheet-text">We read every message. It really helps.</p>
      </div>
    );
  }

  return (
    <>
      <div className="sheet-header">
        <Drawer.Title className="sheet-title">Send feedback</Drawer.Title>
        <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
          <Icon name="solar:close-linear" />
        </Drawer.Close>
      </div>
      <Drawer.Description className="sheet-text">
        Found a bug or have an idea? We&apos;d love to hear it.
      </Drawer.Description>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <Segmented<FeedbackKind>
          className="feedback-kinds"
          label="Feedback type"
          value={kind}
          onChange={(k) => {
            haptic.selection();
            setKind(k);
          }}
          options={[
            { value: "bug", label: <><Icon name="solar:bug-linear" />Bug</> },
            { value: "feature", label: <><Icon name="solar:lightbulb-linear" />Feature</> },
            { value: "feedback", label: <><Icon name="solar:chat-square-like-linear" />Feedback</> },
          ]}
        />

        <label className="field feedback-field">
          <span className="field-label">
            Your message <span>{message.length}/{MAX_LEN}</span>
          </span>
          <textarea
            className="field-input"
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, MAX_LEN))}
            maxLength={MAX_LEN}
            rows={5}
            required
            placeholder={PLACEHOLDERS[kind]}
          />
        </label>

        {error && (
          <p className="sheet-error" role="alert">
            {error}
          </p>
        )}

        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary" disabled={!canSubmit} aria-busy={submitting || undefined}>
            {submitting ? "Sending…" : "Send feedback"}
          </button>
          <button
            type="button"
            className="btn btn--plain"
            onClick={() => {
              haptic.light();
              onClose();
            }}
          >
            Not now
          </button>
        </div>
      </form>
    </>
  );
}

export default FeedbackSheet;
