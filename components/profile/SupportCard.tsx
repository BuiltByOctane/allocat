"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { CrownBadge } from "@/components/ui/CrownBadge";
import { useIsFoundingMember } from "@/lib/hooks/useFoundingMember";

/**
 * Profile → Support row to the support page. Deliberately quiet — AlloCat is
 * free, so this is a doorway to an explanation, not a sales pitch. Renders an `<li>`.
 */
export default function FoundingRow() {
  const isMember = useIsFoundingMember();

  return (
    <li>
      <Link href="/support" className="row">
        {isMember ? (
          <span className="row-icon tone-yellow">
            <CrownBadge size={24} />
          </span>
        ) : (
          <span className="row-icon tone-red">
            <Icon name="solar:heart-bold" />
          </span>
        )}
        <span className="row-body">
          <span className="row-title">{isMember ? "You're a founding member" : "Why AlloCat is free"}</span>
          <span className="row-subtitle">
            {isMember ? "Founding pricing locked for Premium" : "Free today, and what's coming next"}
          </span>
        </span>
        <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
      </Link>
    </li>
  );
}
