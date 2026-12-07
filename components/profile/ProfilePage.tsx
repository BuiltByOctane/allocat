"use client";

import type { CSSProperties } from "react";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Capacitor } from "@capacitor/core";
import { CalendarDays, ChevronRight, History, MessageSquareText, Smartphone, CheckCircle2, Lightbulb, RotateCcw, MessageSquareHeart, Sparkles, Receipt, FileBarChart, Sun, Moon, ShieldCheck, Trash2 } from "lucide-react";
import UserAvatar from "@/components/profile/UserAvatar";
import AvatarPickerSheet from "@/components/profile/AvatarPickerSheet";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { FestiveToggle } from "@/components/festive/FestiveToggle";
import { FestiveCardArt, FestiveCardShade } from "@/components/festive/FestiveCardArt";
import { useFestive } from "@/lib/hooks/useFestive";
import AccentSelector from "@/components/profile/AccentSelector";
import SupportCard from "@/components/profile/SupportCard";
import { useRegisterQuickAction } from "@/lib/providers/QuickActionProvider";
import CurrencySelector from "@/components/profile/CurrencySelector";
import { BudgetCycleSheet } from "@/components/budget/BudgetCycleSheet";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { cycleRangeText } from "@/lib/budget/cycleText";
import NotificationSoundSelector from "@/components/profile/NotificationSoundSelector";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { signOut, deleteAccount } from "@/lib/actions/auth";
import { clearClientSession } from "@/lib/auth/clearSession";
import { useSyncContext } from "@/lib/providers/SyncProvider";
import { useProfile } from "@/lib/hooks/useProfile";
import { useTour } from "@/lib/tour/useTour";
import {
  confirmAutoAllocate,
  setConfirmAutoAllocate,
  weeklyInsightsEnabled,
  setWeeklyInsightsEnabled,
} from "@/lib/sms/notifPrefs";
import { scheduleWeeklyRecap } from "@/lib/sms/recap";
import { SmsReader } from "@/lib/native/SmsReader";
import { useIsFoundingMember } from "@/lib/hooks/useFoundingMember";
import { CrownBadge } from "@/components/ui/CrownBadge";
import { FeedbackSheet } from "@/components/feedback/FeedbackSheet";
import NotificationBell from "@/components/notifications/NotificationBell";
import { track } from "@/lib/analytics/client";
import { IOS_SETUP_HREF, useIosShortcut } from "@/lib/shortcut/useIosShortcut";
import { useWhatsNewUnseen } from "@/lib/hooks/useWhatsNew";
import { WHATS_NEW_URL } from "@/lib/whats-new/format";
import { useWrappedEntryVisible } from "@/lib/hooks/useWrapped";

export default function ProfilePage() {
  const { data: profile } = useProfile();
  const { engine } = useSyncContext();
  const tour = useTour();
  const isFoundingMember = useIsFoundingMember();
  const festive = useFestive();
  const iosShortcut = useIosShortcut();
  const { unseen: whatsNewUnseen } = useWhatsNewUnseen();
  const wrappedVisible = useWrappedEntryVisible();
  const { resolvedTheme, setTheme } = useTheme();

  // Quick-action dock on /profile = light/dark toggle. Icon reflects the
  // theme you'd switch TO; re-registers when the theme changes.
  const toggleTheme = useCallback(() => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
    track("theme_changed", { theme: next });
  }, [resolvedTheme, setTheme]);
  useRegisterQuickAction({
    id: "profile",
    label: "Toggle light / dark",
    icon: resolvedTheme === "dark" ? Sun : Moon,
    onTrigger: toggleTheme,
  });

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
    setConfirm(confirmAutoAllocate());
    setInsights(weeklyInsightsEnabled());
    setIsNative(Capacitor.isNativePlatform());
  }, []);
  function toggleConfirm() {
    const next = !confirm;
    setConfirm(next);
    setConfirmAutoAllocate(next);
    if (Capacitor.isNativePlatform()) {
      void SmsReader.setConfig({ confirmAutoAllocate: next });
    }
  }
  function toggleInsights() {
    const next = !insights;
    setInsights(next);
    setWeeklyInsightsEnabled(next);
    // Schedules immediately when on; cancels the pending one when off.
    void scheduleWeeklyRecap();
  }

  return (
    <div className="px-4 pt-4 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between px-1 pt-1">
        <div>
          <h1 className="font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-foreground">
            Profile
          </h1>
          <p className="text-[11px] font-medium text-muted-foreground mt-1">Financial identity</p>
        </div>
        <NotificationBell />
      </div>

      {/* Lime identity card */}
      <div
        className={`relative overflow-hidden rounded-card p-[18px] flex items-center gap-3.5 text-[var(--accent-ink)] ${
          festive.on ? "festive-card isolate" : "wordmark-watermark bg-accent"
        }`}
        style={festive.on ? ({ "--accent-ink": "#fbf3df" } as CSSProperties) : undefined}
      >
        {festive.on && (
          <>
            {/* Star + top tiers peek in from the right; the crown gets room. */}
            <FestiveCardArt
              kind="tree"
              className="-top-[6px] h-[210px]"
              style={{ right: isFoundingMember ? 34 : -14 }}
            />
            <FestiveCardShade />
          </>
        )}
        <button
          type="button"
          onClick={() => setAvatarOpen(true)}
          aria-label="Change avatar"
          className="relative size-14 shrink-0"
        >
          <span className="flex size-full items-center justify-center rounded-full bg-white/55 overflow-hidden">
            <UserAvatar id={profile?.avatar} size={56} className="size-full" />
          </span>
          <span className="absolute -bottom-1 -right-1 flex items-center justify-center text-[var(--accent-ink)]">
            <span className="material-symbols-outlined text-[18px] leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]">edit</span>
          </span>
        </button>
        <div className="flex-1 min-w-0">
          <Chip tone="good" className={`border-0 ${festive.on ? "bg-white/90 text-[#0b3a22]" : "bg-white/60 text-[var(--accent-ink)]"}`}>
            ✓ Verified
          </Chip>
          <div className="mt-1.5">
            <div className="font-display text-[22px] font-bold truncate" style={{ color: "var(--accent-ink)" }}>
              {profile?.full_name || "Anonymous Architect"}
            </div>
          </div>
          <div className="text-[11px] font-medium text-[var(--accent-ink)] opacity-75 truncate">
            {profile?.email || ""}
          </div>
        </div>
        {isFoundingMember && (
          <CrownBadge size={44} className="self-center -mr-0.5" aria-label="Founding member" />
        )}
      </div>

      {/* Support group */}
      <SupportCard />

      {/* Tools group — the sections that don't have their own nav tab */}
      <p className="t-label text-muted-foreground mt-1 ml-1">Tools</p>

      <Link href="/activity" className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <History size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Activity</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              A timeline of everything you've changed
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      <Link href={WHATS_NEW_URL} className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <Sparkles size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-foreground">
              What&apos;s new
              {whatsNewUnseen && (
                <span aria-label="New updates" className="size-2 rounded-full bg-accent" />
              )}
            </div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              Latest features and fixes
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      {wrappedVisible && (
        <Link href="/wrapped" className="block active:scale-[0.99] transition-transform" onClick={() => track("wrapped_entry_clicked", { source: "profile" })}>
          <Card compact className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/wrapped/3d/gift.png" alt="" className="size-7" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-foreground">Your 2026, wrapped</div>
              <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">Your year-end letter from AlloCat</div>
            </div>
            <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
          </Card>
        </Link>
      )}

      <Link href="/sms" className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <MessageSquareText size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">SMS Transactions</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              Review &amp; allocate spends from SMS
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      {iosShortcut.eligible && (
        <Link href={IOS_SETUP_HREF} className="block active:scale-[0.99] transition-transform">
          <Card compact className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
              <Smartphone size={18} strokeWidth={1.7} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-foreground">iPhone auto-capture</div>
              <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
                {iosShortcut.setUp
                  ? "Set up · manage your Shortcuts key"
                  : "Log spends from bank SMS via Shortcuts"}
              </div>
            </div>
            <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
          </Card>
        </Link>
      )}

      <Link href="/transactions" className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <Receipt size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Transaction history</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              Every spend in one place
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      <Link href="/reports" className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <FileBarChart size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Monthly report</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              Your spending, summarised
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      {/* Preferences group */}
      <p className="t-label text-muted-foreground mt-1 ml-1">Preferences</p>

      <AccentSelector />
      <FestiveToggle />
      <CurrencySelector />
      <BudgetCycleSetting />

      {/* Notifications group */}
      <p className="t-label text-muted-foreground mt-1 ml-1">Notifications</p>

      <Card compact className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
          <CheckCircle2 size={18} strokeWidth={1.7} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-bold text-foreground">Auto-allocate alerts</div>
          <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
            Confirm when a known merchant is auto-logged
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={confirm}
          onClick={toggleConfirm}
          className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
            confirm ? "bg-foreground" : "bg-border"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-card shadow transition-transform ${
              confirm ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </Card>

      {/* Weekly AI insight notification — native-only (scheduled local
          notification that fires when the app is closed). */}
      {isNative && (
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <Lightbulb size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Weekly insights</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              A useful AI summary each Sunday
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={insights}
            onClick={toggleInsights}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              insights ? "bg-foreground" : "bg-border"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-card shadow transition-transform ${
                insights ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </Card>
      )}

      {/* Custom sound is an Android-native feature — the web Notification API
          can't set one, so only show the picker inside the native app. */}
      {isNative && <NotificationSoundSelector />}

      {/* Helper group */}
      <p className="t-label text-muted-foreground mt-1 ml-1">Helper</p>

      <Card compact className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
          <Lightbulb size={18} strokeWidth={1.7} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-bold text-foreground">Guided Tours</div>
          <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
            Show section guides on first visit
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={tour.enabled}
          onClick={() => tour.setEnabled(!tour.enabled)}
          className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
            tour.enabled ? "bg-foreground" : "bg-border"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-card shadow transition-transform ${
              tour.enabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </Card>

      <button
        type="button"
        onClick={() => tour.resetTour()}
        className="block w-full text-left active:scale-[0.99] transition-transform"
      >
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <RotateCcw size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Replay guided tours</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              See the section walkthroughs again from the start
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </button>

      {/* Support group */}
      <p className="t-label text-muted-foreground mt-1 ml-1">Support</p>

      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        className="block w-full text-left active:scale-[0.99] transition-transform"
      >
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <MessageSquareHeart size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Send feedback / Report a bug</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              Tell us what to fix or build next
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </button>

      <a
        href="mailto:innovationsoctane@gmail.com?subject=AlloCat%20Support"
        className="text-center text-[11px] font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground transition-colors py-0.5"
      >
        Or email us directly
      </a>

      {/* Legal group — Play requires the privacy policy and account-deletion
          route to be reachable from inside the app, not just the store listing. */}
      <p className="t-label text-muted-foreground mt-1 ml-1">Legal</p>

      <Link href="/legal/privacy-policy" className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <ShieldCheck size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Privacy policy</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              How your data - including SMS - is handled
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      <Link href="/legal/delete-account" className="block active:scale-[0.99] transition-transform">
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <Trash2 size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Delete account &amp; data</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              What gets removed and how to request it
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </Link>

      {/* Logout */}
      <button
        type="button"
        onClick={() => setLogoutOpen(true)}
        className="mt-2 w-full h-[48px] rounded-pill border border-destructive/40 text-destructive text-sm font-bold uppercase tracking-[0.18em] hover:bg-destructive/10 active:scale-[0.98] transition-all"
      >
        Logout
      </button>

      {/* Delete account (permanent) — required by Play account-deletion policy */}
      <button
        type="button"
        onClick={() => {
          setDeleteError(null);
          setDeleteOpen(true);
        }}
        className="w-full text-center text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground underline underline-offset-4 hover:text-destructive transition-colors py-1"
      >
        Delete account
      </button>

      <ConfirmDrawer
        isOpen={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={async () => {
          if (loggingOut) return;
          setLoggingOut(true);
          // Drain the sync queue FIRST, while the session is still valid, so any
          // just-made mutation (e.g. an SMS allocation) reaches the server before
          // the wipe below destroys the queue. Otherwise re-hydration on return
          // brings the txn back as pending. Best effort — no-op offline.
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
          // Account gone server-side — wipe the local cache, then hard-navigate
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
      />

      <FeedbackSheet isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <footer className="text-center mt-2 opacity-40">
        <p className="figure text-[11px] text-foreground">v1.0.4</p>
        <a
          href="https://octane.team"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] font-medium tracking-widest text-foreground"
        >
          octane.team
        </a>
        <p className="text-[10px] font-medium tracking-widest text-foreground mt-0.5">
          Built by © 2026 Octane Innovations
        </p>
      </footer>
    </div>
  );
}

/** Preferences row: the budget-cycle start day, opening the switch sheet. */
function BudgetCycleSetting() {
  const { startDay, startDayChosen } = useCurrentPeriod();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full text-left active:scale-[0.99] transition-transform"
      >
        <Card compact className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
            <CalendarDays size={18} strokeWidth={1.7} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-bold text-foreground">Budget cycle</div>
            <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
              {startDayChosen ? (
                <>Each budget runs {cycleRangeText(startDay)}</>
              ) : (
                <>
                  Not set · <span className="underline underline-offset-2">Set</span>
                </>
              )}
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={2} className="text-muted-foreground" />
        </Card>
      </button>
      <BudgetCycleSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
