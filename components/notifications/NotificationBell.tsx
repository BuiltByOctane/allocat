"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useUnreadCount } from "@/lib/hooks/useNotifications";

/**
 * Bell entry point to the local notification inbox (kit `.icon-btn`) with a
 * red dot while anything is unread. Shared by the Home and Profile headers.
 */
export default function NotificationBell({ className = "" }: { className?: string }) {
  const unread = useUnreadCount();

  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      className={`icon-btn ${className}`.trim()}
    >
      <Icon name="solar:bell-linear" />
      {unread > 0 && <span className="badge-dot" aria-hidden />}
    </Link>
  );
}
