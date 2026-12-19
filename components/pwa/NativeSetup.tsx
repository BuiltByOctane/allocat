"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SmsReader } from "@/lib/native/SmsReader";
import { Icon } from "@/components/ui/Icon";

const DONE_KEY = "allocat-native-setup-done";

/**
 * First-run native setup (Android only): requests notification + SMS permissions
 * on open, then shows a one-time guide so transaction alerts work even when the
 * app is closed — which requires OEM Autostart + battery-exemption settings that
 * no app can toggle from code.
 */
export function NativeSetup() {
  const [show, setShow] = useState(false);
  const [notif, setNotif] = useState<boolean | null>(null);
  const [sms, setSms] = useState<boolean | null>(null);
  // Which step's permission request is in flight — so its button shows a busy
  // state instead of looking frozen while the native OS prompt + grant round-trip
  // resolves.
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    // Show the disclosure on first run only. We deliberately do NOT request any
    // permission here — the SMS prominent-disclosure policy requires the OS
    // permission prompt to fire only AFTER the user reads this and taps Allow.
    try {
      if (localStorage.getItem(DONE_KEY) !== "1") setShow(true);
    } catch {
      /* ignore */
    }
    // Already granted (e.g. in onboarding)? Show that step as done.
    SmsReader.checkPermission()
      .then((r) => {
        if (r.granted) setSms(true);
      })
      .catch(() => {});
  }, []);

  function dismiss() {
    try {
      localStorage.setItem(DONE_KEY, "1");
    } catch {
      /* ignore */
    }
    setShow(false);
  }

  if (!show) return null;

  return (
    <div className="gate gate--steps" role="dialog" aria-modal="true" aria-labelledby="native-setup-title">
      <div className="gate-inner">
        <div className="gate-head">
          <span className="gate-art" aria-hidden>
            <Icon name="solar:bell-bing-bold" />
          </span>
          <h1 id="native-setup-title" className="gate-title">
            Transaction alerts
          </h1>
          <p className="gate-text">
            AlloCat reads only your bank/UPI <strong>transaction</strong> SMS to
            auto-track spending. Messages are parsed <strong>on your device</strong>;
            the raw SMS text is never uploaded and never shared with anyone. OTPs and
            personal messages are ignored. For this to work even when the app is
            closed, grant the permissions and enable the two device settings below.
          </p>
          <a href="/legal/privacy-policy" className="gate-link">
            Read our privacy policy
          </a>
        </div>

        <ul className="list gate-steps">
          <Step
            n={1}
            done={notif === true}
            busy={busy === 1}
            title="Allow notifications"
            desc="So budget and transaction alerts can reach you."
            action="Allow"
            onClick={async () => {
              setBusy(1);
              try {
                const { LocalNotifications } = await import(
                  "@capacitor/local-notifications"
                );
                const p = await LocalNotifications.requestPermissions();
                setNotif(p.display === "granted");
                if (p.display !== "granted") await SmsReader.openAppSettings();
              } catch {
                /* ignore */
              } finally {
                setBusy(null);
              }
            }}
          />

          <Step
            n={2}
            done={sms === true}
            busy={busy === 2}
            title="Allow SMS access"
            desc="Only financial transaction SMS are read - on-device, never sent."
            action="Allow"
            onClick={async () => {
              setBusy(2);
              try {
                const r = await SmsReader.requestPermission();
                setSms(r.granted);
                if (!r.granted) await SmsReader.openAppSettings();
              } catch {
                /* ignore */
              } finally {
                setBusy(null);
              }
            }}
          />

          <Step
            n={3}
            title="Enable Autostart"
            desc="Lets AlloCat catch transactions when the app is closed. This opens your phone Settings - search for “Auto start” (or “Autostart” / “Background”), open it, find AlloCat and turn it ON."
            action="Open settings"
            onClick={() => void SmsReader.openAutostartSettings()}
          />

          <Step
            n={4}
            title="Don't restrict battery"
            desc="Stops the system from killing the SMS listener in the background. This opens Battery optimization - find AlloCat in the list and set it to “Don't optimize” (or “Unrestricted” / “No restrictions”)."
            action="Open settings"
            onClick={() => void SmsReader.openBatterySettings()}
          />
        </ul>

        <div className="btn-stack">
          <button type="button" onClick={dismiss} className="btn btn--primary">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  desc,
  action,
  onClick,
  done,
  busy,
}: {
  n: number;
  title: string;
  desc: string;
  action: string;
  onClick: () => void;
  done?: boolean;
  busy?: boolean;
}) {
  return (
    <li>
      <div className="row row--wrap">
        <span className={`row-icon ${done ? "tone-green" : "tone-blue"}`} aria-hidden>
          {done ? <Icon name="solar:check-read-linear" /> : <span className="gate-step-n">{n}</span>}
        </span>
        <span className="row-body">
          <span className="row-title row-title--strong">{title}</span>
          <span className="row-subtitle">{desc}</span>
          <button
            type="button"
            onClick={onClick}
            disabled={done || busy}
            aria-busy={busy || undefined}
            className="btn btn--tinted btn--sm gate-step-action"
          >
            {done ? "Granted" : busy ? "Requesting…" : action}
          </button>
        </span>
      </div>
    </li>
  );
}
