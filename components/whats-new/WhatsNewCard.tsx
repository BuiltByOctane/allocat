"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { TagPill } from "@/components/whats-new/TagPill";
import { useWhatsNewUnseen } from "@/lib/hooks/useWhatsNew";
import { WHATS_NEW_URL } from "@/lib/whats-new/format";
import { markSeen } from "@/lib/whats-new/local";

/**
 * Dashboard announcement for the newest unseen changelog entry. Hidden when
 * there is nothing unseen, when the table is empty, or when localStorage is
 * unavailable (the hook reports `unseen: false` then).
 */
export function WhatsNewCard() {
  const { unseen, latest } = useWhatsNewUnseen();
  if (!unseen || !latest) return null;

  const dismiss = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    markSeen(latest.published_at);
  };

  const tag = latest.tags[0];

  return (
    <ul className="list home-promo">
      <li>
        <Link href={WHATS_NEW_URL} className="row">
          <span className="row-icon tone-purple">
            <Icon name="solar:stars-bold" />
          </span>
          <span className="row-body">
            <span className="row-subtitle">New in AlloCat</span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="row-title row-title--strong truncate">{latest.title}</span>
              {tag && <TagPill tag={tag} />}
            </span>
          </span>
          <button type="button" className="icon-btn icon-btn--sm icon-btn--plain" onClick={dismiss} aria-label="Dismiss">
            <Icon name="solar:close-linear" />
          </button>
          <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
        </Link>
      </li>
    </ul>
  );
}

export default WhatsNewCard;
