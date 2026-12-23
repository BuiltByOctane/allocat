"use client";

import { useState, type FormEvent } from "react";
import { Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { AVATARS, DEFAULT_AVATAR } from "@/lib/profile/avatars";
import { DISPLAY_NAME_MAX, validateDisplayName } from "@/lib/profile/displayName";
import { useUpdateIdentity, type IdentityChange } from "@/lib/hooks/useUpdateIdentity";
import UserAvatar from "./UserAvatar";

interface AvatarPickerSheetProps {
  open: boolean;
  onClose: () => void;
  current: string | null | undefined;
  currentName: string | null | undefined;
}

/**
 * Profile card sheet: pick the avatar (all twelve in one tight grid, so the
 * sheet never scrolls on a phone) and edit the display name. One Save writes both.
 */
export default function AvatarPickerSheet({ open, onClose, current, currentName }: AvatarPickerSheetProps) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title="Edit profile" className="identity-sheet">
      {/* The sheet content unmounts when closed, so the draft restarts from the saved values each time. */}
      <IdentityForm current={current} currentName={currentName} onDone={onClose} />
    </Sheet>
  );
}

function IdentityForm({
  current,
  currentName,
  onDone,
}: {
  current: string | null | undefined;
  currentName: string | null | undefined;
  onDone: () => void;
}) {
  const update = useUpdateIdentity();
  const savedAvatar = current ?? DEFAULT_AVATAR;
  const savedName = currentName?.trim() ?? "";
  const [avatar, setAvatar] = useState(savedAvatar);
  const [name, setName] = useState(savedName);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (update.isPending) return;
    const checked = validateDisplayName(name);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    const change: IdentityChange = {};
    if (avatar !== savedAvatar) change.avatar = avatar;
    if (checked.value !== savedName) change.fullName = checked.value;
    if (change.avatar === undefined && change.fullName === undefined) {
      onDone();
      return;
    }
    setError(null);
    try {
      await update.mutateAsync(change);
      onDone();
    } catch {
      setError("Couldn't save. Check your connection and try again.");
    }
  }

  return (
    <form className="identity-form" onSubmit={save} noValidate>
      <div className="identity-preview" aria-hidden>
        <UserAvatar id={avatar} size={88} />
      </div>

      <div className="avatar-grid" role="group" aria-label="Avatar">
        {AVATARS.map((a) => {
          const active = a.id === avatar;
          return (
            <button
              key={a.id}
              type="button"
              className="avatar-option"
              onClick={() => setAvatar(a.id)}
              aria-label={a.label}
              aria-pressed={active}
            >
              <UserAvatar id={a.id} size={64} />
              {active && <Icon name="solar:check-circle-bold" className="avatar-option-check" />}
            </button>
          );
        })}
      </div>

      <label className="field">
        <span className="field-label">Name</span>
        <input
          className="field-input"
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="name"
          enterKeyHint="done"
          placeholder="Your name"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "identity-error" : undefined}
        />
      </label>
      {error ? (
        <p className="sheet-error" id="identity-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="sheet-actions">
        <button
          type="submit"
          className="btn btn--primary"
          disabled={update.isPending}
          aria-busy={update.isPending || undefined}
        >
          {update.isPending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
