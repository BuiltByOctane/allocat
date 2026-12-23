"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Capacitor } from "@capacitor/core";
import { Caption, List, Page, PageHead, Row, Section } from "@/components/kit";
import { SwitchRow } from "@/components/profile/SwitchRow";
import { Icon } from "@/components/ui/Icon";
import UserAvatar from "@/components/profile/UserAvatar";
import AvatarPickerSheet from "@/components/profile/AvatarPickerSheet";
import CurrencyRow from "@/components/profile/CurrencySelector";
import NotificationSoundRow from "@/components/profile/NotificationSoundSelector";
import { BudgetCycleSheet } from "@/components/budget/BudgetCycleSheet";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { startDayText } from "@/lib/budget/cycleText";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { signOut, deleteAccount } from "@/lib/actions/auth";
import { clearClientSession } from "@/lib/auth/clearSession";
import { useSyncContext } from "@/lib/providers/SyncProvider";
import { useProfile } from "@/lib/hooks/useProfile";
import {
  confirmAutoAllocate,
  setConfirmAutoAllocate,
  weeklyInsightsEnabled,
  setWeeklyInsightsEnabled,
} from "@/lib/sms/notifPrefs";
import { scheduleWeeklyRecap } from "@/lib/sms/recap";
import { SmsReader } from "@/lib/native/SmsReader";
import { APP_VERSION, FeedbackSheet } from "@/components/feedback/FeedbackSheet";
import { PremiumSheet } from "@/components/ai/premium/PremiumSheet";
import { useAiAccess } from "@/components/ai/premium/useAiAccess";
import { track } from "@/lib/analytics/client";
import { IOS_SETUP_HREF, useIosShortcut } from "@/lib/shortcut/useIosShortcut";
import { usePendingSms } from "@/lib/hooks/useSmsTransactions";
import { useUnreadCount } from "@/lib/hooks/useNotifications";

const SUPPORT_MAILTO = "mailto:innovationsoctane@gmail.com?subject=AlloCat%20Support";

const subscribeNoop = () => () => {};

export default function ProfilePage() {
  const { data: profile } = useProfile();
  const { engine } = useSyncContext();
  const iosShortcut = useIosShortcut();
  const { data: pending } = usePendingSms();
  const unread = useUnreadCount();

  const [confirm, setConfirm] = useState(true);
  const [insights, setInsights] = useState(true);
  const [isNative, setIsNative] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  useEffect(() => {
    // Device-local prefs (localStorage / Capacitor) are client-only.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConfirm(confirmAutoAllocate());
    setInsights(weeklyInsightsEnabled());
    setIsNative(Capacitor.isNativePlatform());
  }, []);

  function toggleConfirm(next: boolean) {
    setConfirm(next);
    setConfirmAutoAllocate(next);
    if (Capacitor.isNativePlatform()) {
      void SmsReader.setConfig({ confirmAutoAllocate: next });
    }
  }
  function toggleInsights(next: boolean) {
    setInsights(next);
    setWeeklyInsightsEnabled(next);
    // Schedules immediately when on; cancels the pending one when off.
    void scheduleWeeklyRecap();
  }

  // The server (and the hydrating first client render) cannot see the cached
  // profile or the on-device counts, so those render only once mounted; the
  // first render matches the server exactly (no hydration mismatch).
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const me = mounted ? profile : undefined;
  const pendingCount = mounted ? (pending?.length ?? 0) : 0;
  const name = me ? me.full_name?.trim() || "Anonymous Architect" : null;

  return (
    <Page tabbed className="me">
      <PageHead title="Profile" />

      <Section className="me-hero">
        <button
          type="button"
          className="card card--hero me-identity pressable paw-watermark"
          onClick={() => setAvatarOpen(true)}
          aria-label="Edit profile"
        >
          <span className="me-avatar">
            {me ? <UserAvatar id={me.avatar} size={60} /> : <span className="me-avatar-skel" aria-hidden />}
          </span>
          <span className="me-who">
            <span className="me-name">
              {name !== null ? (
                <span className="me-name-text">{name}</span>
              ) : (
                <span className="me-name-skel" aria-hidden />
              )}
              <Icon name="solar:verified-check-bold" className="verified" label="Verified" />
            </span>
            {me?.email ? <span className="me-meta">{me.email}</span> : null}
          </span>
          <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
        </button>
      </Section>

      <Section>
        <List>
          <PremiumRow />
        </List>
      </Section>

      <Section>
        <Caption>Tools</Caption>
        <List>
          <Row
            href="/sms"
            icon="solar:inbox-in-bold"
            tone="blue"
            title="SMS transactions"
            value={pendingCount > 0 ? `${pendingCount} pending` : undefined}
            chevron
          />
          {iosShortcut.eligible && (
            <Row
              href={IOS_SETUP_HREF}
              icon="solar:smartphone-2-bold"
              tone="gray"
              title="iPhone auto-capture"
              value={iosShortcut.setUp ? "On" : "Set up"}
              chevron
            />
          )}
          <Row href="/transactions" icon="solar:bill-list-bold" tone="teal" title="Transaction history" chevron />
          <Row
            href="/notifications"
            icon="solar:bell-bold"
            tone="red"
            title="Notifications"
            value={mounted && unread > 0 ? `${unread} new` : undefined}
            chevron
          />
        </List>
      </Section>

      <Section>
        <Caption>Preferences</Caption>
        <List>
          <AppearanceRow />
          <CurrencyRow />
          <BudgetCycleRow />
        </List>
      </Section>

      <Section>
        <Caption>Notifications</Caption>
        <List>
          <SwitchRow
            icon="solar:check-circle-bold"
            tone="green"
            title="Auto-allocate alerts"
            subtitle="Confirm when a known merchant is auto-logged"
            checked={confirm}
            onChange={toggleConfirm}
          />
          {/* Weekly AI insight - a scheduled local notification, native only. */}
          {isNative && (
            <SwitchRow
              icon="solar:lightbulb-bold"
              tone="yellow"
              title="Weekly insights"
              subtitle="A useful AI summary each Sunday"
              checked={insights}
              onChange={toggleInsights}
            />
          )}
          {/* Custom sound is Android-native; the web Notification API can't set one. */}
          {isNative && <NotificationSoundRow />}
        </List>
      </Section>

      <Section>
        <Caption>Support</Caption>
        <List>
          <Row
            icon="solar:chat-square-like-bold"
            tone="blue"
            title="Send feedback"
            subtitle="Report a bug or ask for a feature"
            onClick={() => setFeedbackOpen(true)}
            chevron
          />
          <li>
            <a className="row" href={SUPPORT_MAILTO}>
              <span className="row-icon tone-mint">
                <Icon name="solar:letter-bold" />
              </span>
              <span className="row-body">
                <span className="row-title">Email us</span>
              </span>
              <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
            </a>
          </li>
        </List>
      </Section>

      {/* Play requires the privacy policy and account-deletion route to be
          reachable from inside the app, not just the store listing. */}
      <Section>
        <Caption>Legal</Caption>
        <List>
          <Row href="/legal/privacy-policy" icon="solar:shield-check-bold" tone="gray" title="Privacy policy" chevron />
          <Row href="/legal/terms" icon="solar:document-text-bold" tone="gray" title="Terms of service" chevron />
          <Row
            href="/legal/delete-account"
            icon="solar:document-bold"
            tone="gray"
            title="Account & data deletion"
            chevron
          />
        </List>
      </Section>

      <Section>
        <List flush>
          <Row className="row--center" danger title="Log out" onClick={() => setLogoutOpen(true)} />
          <Row
            className="row--center"
            danger
            title="Delete account"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          />
        </List>
        <p className="section-footer me-version">
          AlloCat v{APP_VERSION} · Built by{" "}
          <a href="https://octane.team" target="_blank" rel="noopener noreferrer">
            Octane Innovations
          </a>
        </p>
      </Section>

      <ConfirmDrawer
        isOpen={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={async () => {
          if (loggingOut) return;
          setLoggingOut(true);
          // Drain the sync queue FIRST, while the session is still valid, so any
          // just-made mutation (e.g. an SMS allocation) reaches the server before
          // the wipe below destroys the queue. Otherwise re-hydration on return
          // brings the txn back as pending. Best effort - no-op offline.
          if (engine) await engine.flush();
          // Wipe IDB + account-scoped localStorage, drop the server session,
          // then hard-navigate so the in-memory React Query cache is gone too.
          await clearClientSession();
          await signOut();
          window.location.href = "/auth/login";
        }}
        title="Log out?"
        description="You'll need to sign in again to access your account."
        confirmText={loggingOut ? "Logging out…" : "Log out"}
        cancelText="Cancel"
      />

      <ConfirmDrawer
        isOpen={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        onConfirm={async () => {
          if (deleting) return;
          setDeleting(true);
          setDeleteError(null);
          const res = await deleteAccount();
          if ("error" in res) {
            setDeleteError(res.error);
            setDeleting(false);
            return;
          }
          // Account gone server-side - wipe the local cache, then hard-navigate
          // so all in-memory React Query / provider state is dropped too.
          await clearClientSession();
          window.location.href = "/auth/login";
        }}
        title="Delete account?"
        description={
          deleteError
            ? `Couldn't delete: ${deleteError}`
            : "This permanently deletes your account and all your data - budgets, goals, debts, assets and transactions. This cannot be undone."
        }
        confirmText={deleting ? "Deleting…" : "Delete forever"}
        cancelText="Cancel"
      />

      <AvatarPickerSheet
        open={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        current={profile?.avatar}
        currentName={profile?.full_name}
      />

      <FeedbackSheet isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </Page>
  );
}

/** Preferences row: dark mode on/off (next-themes), as a switch per the design. */
function AppearanceRow() {
  const { resolvedTheme, setTheme } = useTheme();
  // next-themes only knows the resolved theme on the client.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <SwitchRow
      icon="solar:moon-bold"
      tone="indigo"
      title="Dark mode"
      checked={dark}
      onChange={(next) => {
        const value = next ? "dark" : "light";
        setTheme(value);
        track("theme_changed", { theme: value });
      }}
    />
  );
}

/** AlloCat Premium: credits left for a Premium account, else the way in. */
function PremiumRow() {
  const { data } = useAiAccess();
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [open, setOpen] = useState(false);
  const credits = mounted ? data?.credits : null;
  return (
    <>
      <Row
        icon="solar:stars-bold"
        tone="purple"
        title="AlloCat Premium"
        value={credits ? `${credits.monthlyLeft + credits.pack} credits left` : undefined}
        onClick={() => setOpen(true)}
        chevron
      />
      <PremiumSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Preferences row: the budget-cycle start day, opening the switch sheet. */
function BudgetCycleRow() {
  const { startDay, startDayChosen } = useCurrentPeriod();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row
        icon="solar:calendar-bold"
        tone="red"
        title="Budget cycle"
        value={startDayChosen ? startDayText(startDay) : "Not set"}
        onClick={() => setOpen(true)}
        chevron
      />
      <BudgetCycleSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
