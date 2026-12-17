"use client";

import { useEffect, useState } from "react";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { enableWebPush } from "@/lib/push/webPush";
import { Icon } from "@/components/ui/Icon";

const SESSION_KEY = "push-prompt-sessions";
const DISMISS_KEY = "push-prompt-dismissed";
const MIN_SESSIONS = 2;
const DISMISS_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

function bumpSessionCount(): number {
  const raw = localStorage.getItem(SESSION_KEY);
  const n = raw ? parseInt(raw, 10) || 0 : 0;
  const next = n + 1;
  localStorage.setItem(SESSION_KEY, String(next));
  return next;
}

export function PushPermissionPrompt() {
  const haptic = useHaptic();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
    if (!("PushManager" in window)) return;
    if (Notification.permission !== "default") return;

    const dismissedAt = localStorage.getItem(DISMISS_KEY);
    if (dismissedAt && Date.now() - parseInt(dismissedAt, 10) < DISMISS_DURATION_MS) return;

    const sessions = bumpSessionCount();
    if (sessions < MIN_SESSIONS) return;

    const t = setTimeout(() => setVisible(true), 1500);
    return () => clearTimeout(t);
  }, []);

  async function handleEnable() {
    haptic.medium();
    setBusy(true);
    try {
      const state = await enableWebPush();
      if (state !== "on") {
        setVisible(false);
        return;
      }
      haptic.success();
      setVisible(false);
    } catch (err) {
      console.error("[PushPermissionPrompt] enable failed:", err);
      haptic.error();
    } finally {
      setBusy(false);
    }
  }

  function handleDismiss() {
    haptic.light();
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="float-prompt" role="dialog" aria-label="Get budget alerts">
      <span className="row-icon tone-red" aria-hidden>
        <Icon name="solar:bell-bing-bold" />
      </span>

      <div className="float-prompt-body">
        <p className="float-prompt-title">Get budget alerts</p>
        <p className="float-prompt-text">Notify me on overruns and goal milestones.</p>
      </div>

      <div className="float-prompt-actions">
        <button
          type="button"
          onClick={handleEnable}
          disabled={busy}
          aria-busy={busy || undefined}
          className="btn btn--primary btn--sm"
        >
          Enable
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="icon-btn icon-btn--sm icon-btn--plain"
          aria-label="Dismiss"
        >
          <Icon name="solar:close-linear" />
        </button>
      </div>
    </div>
  );
}
