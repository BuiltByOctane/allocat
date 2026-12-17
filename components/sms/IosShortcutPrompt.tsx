"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { IOS_SETUP_HREF, useIosShortcut } from "@/lib/shortcut/useIosShortcut";

const DISMISS_KEY = "allocat-ios-shortcut-prompt-dismissed";

/**
 * Slim dashboard row inviting iPhone users to set up SMS auto-capture.
 * Hidden once a key exists on this device or the row is dismissed.
 */
export function IosShortcutPrompt() {
  const { eligible, setUp } = useIosShortcut();
  const haptic = useHaptic();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!eligible || setUp || dismissed) return null;

  const dismiss = () => {
    haptic.light();
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setDismissed(true);
  };

  return (
    <ul className="list home-promo">
      <li>
        <div className="row">
          <span className="row-icon tone-green">
            <Icon name="solar:smartphone-bold" />
          </span>
          <span className="row-body">
            <span className="row-title">Log spends from bank SMS automatically on iPhone.</span>
          </span>
          <Link href={IOS_SETUP_HREF} onClick={() => haptic.light()} className="btn btn--tinted btn--sm">
            Set up
          </Link>
          <button type="button" className="icon-btn icon-btn--sm icon-btn--plain" onClick={dismiss} aria-label="Dismiss">
            <Icon name="solar:close-linear" />
          </button>
        </div>
      </li>
    </ul>
  );
}
