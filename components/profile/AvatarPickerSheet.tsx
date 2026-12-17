"use client";

import { Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { AVATARS, DEFAULT_AVATAR } from "@/lib/profile/avatars";
import { useUpdateAvatar } from "@/lib/hooks/useUpdateAvatar";
import UserAvatar from "./UserAvatar";

interface AvatarPickerSheetProps {
  open: boolean;
  onClose: () => void;
  current: string | null | undefined;
}

export default function AvatarPickerSheet({ open, onClose, current }: AvatarPickerSheetProps) {
  const updateAvatar = useUpdateAvatar();
  const selected = current ?? DEFAULT_AVATAR;

  function pick(id: string) {
    if (id !== selected) updateAvatar.mutate(id);
    onClose();
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Choose your avatar"
      description="Pick the cat that's most you."
    >
      <div className="avatar-grid">
        {AVATARS.map((a) => {
          const active = a.id === selected;
          return (
            <button
              key={a.id}
              type="button"
              className="avatar-option"
              onClick={() => pick(a.id)}
              disabled={updateAvatar.isPending}
              aria-label={a.label}
              aria-pressed={active}
            >
              <UserAvatar id={a.id} size={96} />
              {active && <Icon name="solar:check-circle-bold" className="avatar-option-check" />}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
