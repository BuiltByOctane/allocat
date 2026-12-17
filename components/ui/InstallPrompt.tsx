"use client";

import { useEffect, useState } from "react";
import { usePWAInstall } from "@/lib/hooks/usePWAInstall";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { Icon } from "@/components/ui/Icon";

function playChime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;
    const notes = [
      { f: 1046.5, t: 0 },
      { f: 1396.91, t: 0.07 },
      { f: 2093.0, t: 0.14 },
    ];
    const master = ctx.createGain();
    master.gain.value = 0.12;
    master.connect(ctx.destination);
    notes.forEach(({ f, t }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now + t);
      const start = now + t;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(1, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 0.36);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {}
}

export function InstallPrompt() {
  const { canInstall, isIOS, prompt, dismiss } = usePWAInstall();
  const haptic = useHaptic();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!canInstall) return;
    const t = setTimeout(() => {
      setVisible(true);
      playChime();
    }, 800);
    return () => clearTimeout(t);
  }, [canInstall]);

  if (!canInstall) return null;

  const handleInstall = async () => {
    haptic.medium();
    await prompt();
  };

  const handleDismiss = () => {
    haptic.light();
    setVisible(false);
    setTimeout(dismiss, 300);
  };

  return (
    <div className="float-prompt" data-visible={visible} role="dialog" aria-label="Install AlloCat">
      <span className="row-icon tone-blue" aria-hidden>
        <Icon name="solar:smartphone-2-bold" />
      </span>

      <div className="float-prompt-body">
        <p className="float-prompt-title">Install AlloCat</p>
        {isIOS ? (
          <p className="float-prompt-text">
            Tap <Icon name="solar:share-linear" label="Share" /> then &ldquo;Add to Home Screen&rdquo;
          </p>
        ) : (
          <p className="float-prompt-text">Get the full app experience</p>
        )}
      </div>

      <div className="float-prompt-actions">
        {!isIOS && (
          <button type="button" onClick={handleInstall} className="btn btn--primary btn--sm">
            Install
          </button>
        )}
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
