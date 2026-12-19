"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { updateUserIdentity } from "@/lib/actions/profile";
import { PROFILE_KEY } from "@/lib/hooks/useProfile";
import { isKnownAvatar } from "@/lib/profile/avatars";
import { validateDisplayName } from "@/lib/profile/displayName";

export interface IdentityChange {
  avatar?: string;
  fullName?: string;
}

/** Save the avatar and/or display name: optimistic IDB write, rolled back on failure. */
export function useUpdateIdentity() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (change: IdentityChange) => {
      const patch: { avatar?: string; full_name?: string } = {};
      if (change.avatar !== undefined) {
        if (!isKnownAvatar(change.avatar)) {
          throw new Error(`Unknown avatar: ${change.avatar}`);
        }
        patch.avatar = change.avatar;
      }
      if (change.fullName !== undefined) {
        const name = validateDisplayName(change.fullName);
        if (!name.ok) throw new Error(name.error);
        patch.full_name = name.value;
      }

      // Optimistic IDB write + cache update so the Profile card re-renders immediately.
      const db = getDB();
      const rows = await db.profiles.toArray();
      const current = rows[0];
      if (current) {
        const next = { ...current, ...patch };
        await db.profiles.put(next);
        qc.setQueryData(PROFILE_KEY, next);
      }

      const result = await updateUserIdentity({
        avatar: patch.avatar,
        fullName: patch.full_name,
      });
      if ("error" in result && result.error) {
        // Roll back IDB on server failure.
        if (current) {
          await db.profiles.put(current);
          qc.setQueryData(PROFILE_KEY, current);
        }
        throw new Error(result.error);
      }
      return patch;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });
}
