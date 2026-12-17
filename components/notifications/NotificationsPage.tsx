"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Caption, Empty, List, NavAction, NavBar, Page, PageHead, Row, Section, type RowTone } from "@/components/kit";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { useNotifications, useNotificationActions } from "@/lib/hooks/useNotifications";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { groupByLabel, notificationGroup, notificationTime } from "@/lib/notify/inboxFormat";
import type { NotificationRow, NotifKind } from "@/lib/db";

const KIND_TILE: Record<NotifKind, { icon: SolarIconName; tone: RowTone }> = {
  "wild-spend": { icon: "solar:paw-bold", tone: "purple" },
  "near-limit": { icon: "solar:pie-chart-2-bold", tone: "orange" },
  overspend: { icon: "solar:fire-bold", tone: "red" },
  pace: { icon: "solar:speedometer-middle-bold", tone: "yellow" },
  "auto-allocate": { icon: "solar:magic-stick-3-bold", tone: "green" },
  "budget-reminder": { icon: "solar:calendar-mark-bold", tone: "blue" },
  "whats-new": { icon: "solar:stars-bold", tone: "indigo" },
  other: { icon: "solar:bell-bold", tone: "gray" },
};

export default function NotificationsPage() {
  const router = useRouter();
  const { def } = useCurrency();
  const { data, isLoading } = useNotifications();
  const { markRead, markAllRead, removeOne, clearAll } = useNotificationActions();
  const [now] = useState(() => Date.now());
  const [clearOpen, setClearOpen] = useState(false);

  const rows = data ?? [];
  const groups = groupByLabel(rows, (n) => notificationGroup(n.createdAt, now, def.locale));
  const hasUnread = rows.some((n) => !n.read);

  async function open(n: NotificationRow) {
    if (!n.read) await markRead(n.id);
    if (n.url) router.push(n.url);
  }

  return (
    <Page className="notifications">
      <NavBar
        backHref="/profile"
        action={
          <NavAction disabled={!hasUnread} onClick={() => void markAllRead()}>
            Mark all read
          </NavAction>
        }
      />
      <PageHead title="Notifications" subtitle="Alerts sent to this device" />

      {isLoading && (
        <Section>
          <div className="skel-stack" aria-busy="true" aria-label="Loading">
            <span className="skel" style={{ height: 220, borderRadius: 20 }} />
          </div>
        </Section>
      )}

      {!isLoading && rows.length === 0 && (
        <Section>
          <Empty
            icon="solar:bell-off-linear"
            title="No notifications"
            text="Spend and budget alerts will show up here."
          />
        </Section>
      )}

      {groups.map(({ label, items }) => (
        <Section key={label}>
          <Caption>{label}</Caption>
          <List>
            {items.map((n) => {
              const tile = KIND_TILE[n.kind] ?? KIND_TILE.other;
              return (
                <li key={n.id}>
                  <div className={`row notification${n.read ? "" : " is-unread"}`}>
                    <span className={`row-icon tone-${tile.tone}`}>
                      <Icon name={tile.icon} />
                    </span>
                    <button type="button" className="row-body notification-open" onClick={() => void open(n)}>
                      <span className="notification-top">
                        <span className="row-title">{n.title}</span>
                        <span className="notification-time">
                          {!n.read && <span className="visually-hidden">Unread, </span>}
                          {notificationTime(n.createdAt, now, def.locale)}
                        </span>
                      </span>
                      {n.body ? <span className="notification-text">{n.body}</span> : null}
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm icon-btn--plain notification-dismiss"
                      onClick={() => void removeOne(n.id)}
                      aria-label="Dismiss notification"
                    >
                      <Icon name="solar:close-linear" />
                    </button>
                  </div>
                </li>
              );
            })}
          </List>
        </Section>
      ))}

      {rows.length > 0 && (
        <Section>
          <List flush>
            <Row className="row--center" danger title="Clear all" onClick={() => setClearOpen(true)} />
          </List>
        </Section>
      )}

      <ConfirmDrawer
        isOpen={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={() => {
          setClearOpen(false);
          void clearAll();
        }}
        title="Clear all notifications?"
        description="This removes every notification from this device."
        confirmText="Clear all"
      />
    </Page>
  );
}
