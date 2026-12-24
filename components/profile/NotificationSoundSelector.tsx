"use client";

import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Row, Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import {
  NOTIF_SOUNDS,
  DEFAULT_NOTIF_SOUND,
  notifSoundLabel,
  nativeSoundKey,
  type NotifSoundId,
} from "@/lib/native/notifSounds";
import { notifSound, setNotifSound, confirmAutoAllocate } from "@/lib/sms/notifPrefs";
import { SmsReader } from "@/lib/native/SmsReader";

/** Notifications row: the alert tone (native only), chosen in a sheet with tap-to-preview. Renders an `<li>`. */
export default function NotificationSoundRow() {
  const haptic = useHaptic();
  const [sound, setSound] = useState<NotifSoundId>(DEFAULT_NOTIF_SOUND);
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // The stored sound lives in localStorage (client-only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSound(notifSound());
    setHydrated(true);
  }, []);

  function select(id: NotifSoundId) {
    haptic.selection();
    setSound(id);
    setNotifSound(id);

    // Preview on tap (no preview asset for the system default).
    const preview = NOTIF_SOUNDS.find((s) => s.id === id)?.preview;
    if (preview) {
      try {
        audioRef.current?.pause();
        const a = new Audio(preview);
        audioRef.current = a;
        void a.play().catch(() => {});
      } catch {
        /* ignore */
      }
    }

    // Push to the native layer so the closed-app notification uses it.
    if (Capacitor.isNativePlatform()) {
      void SmsReader.setConfig({
        confirmAutoAllocate: confirmAutoAllocate(),
        sound: nativeSoundKey(id),
      });
    }
  }

  return (
    <>
      <Row
        icon="solar:music-note-bold"
        tone="pink"
        title="Notification sound"
        value={hydrated ? notifSoundLabel(sound) : undefined}
        onClick={() => setOpen(true)}
        chevron
      />
      <Sheet open={open} onOpenChange={setOpen} title="Notification sound" description="Tap a sound to hear it.">
        <ul className="list me-options">
          {NOTIF_SOUNDS.map((s) => {
            const selected = hydrated && sound === s.id;
            return (
              <li key={s.id}>
                <button type="button" className="row me-option" aria-pressed={selected} onClick={() => select(s.id)}>
                  <span className="row-icon tone-pink">
                    <Icon name="solar:music-note-bold" />
                  </span>
                  <span className="row-body">
                    <span className="row-title">{s.label}</span>
                  </span>
                  <span className="me-option-check">{selected && <Icon name="solar:check-linear" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="sheet-actions">
          <button type="button" className="btn btn--primary" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      </Sheet>
    </>
  );
}
