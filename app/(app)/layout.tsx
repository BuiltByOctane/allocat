import BottomDock from "@/components/BottomDock";
import SidebarNav from "@/components/SidebarNav";
import { SyncProvider } from "@/lib/providers/SyncProvider";
import { QuickActionProvider } from "@/lib/providers/QuickActionProvider";
import { InstallPrompt } from "@/components/ui/InstallPrompt";
import { AppBadgeReset } from "@/components/pwa/AppBadgeReset";
import { PushPermissionPrompt } from "@/components/pwa/PushPermissionPrompt";
import { SmsBridgeGate } from "@/components/pwa/SmsBridge";
import { ShortcutReconcilerGate } from "@/components/pwa/ShortcutReconciler";
import { PushRegistration } from "@/components/pwa/PushRegistration";
import { SheetScrollLock } from "@/components/pwa/SheetScrollLock";
import { KeyboardInset } from "@/components/pwa/KeyboardInset";
import { NativeSetup } from "@/components/pwa/NativeSetup";
import { TourPrompt } from "@/components/tour/TourPrompt";
import { TourProvider } from "@/lib/tour/TourContext";
import { CurrencyProvider } from "@/lib/providers/CurrencyProvider";
import { CarryController } from "@/components/budget/CarryController";
import { BudgetReminderController } from "@/components/budget/BudgetReminderController";
import { PullToRefresh } from "@/components/PullToRefresh";
import { PagerGate } from "@/components/pager/PagerGate";
import { FestiveBackdrop } from "@/components/festive/FestiveBackdrop";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <TourProvider>
    <SyncProvider>
    <CurrencyProvider>
    <QuickActionProvider>
      <div
        className="relative isolate flex flex-col min-h-[100dvh] w-full max-w-[480px] mx-auto md:max-w-full md:flex-row bg-background overflow-x-hidden md:overflow-x-visible"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <FestiveBackdrop />
        <SidebarNav />
        {/* Mobile scrolls at the document level (not an inner overflow container)
            so the fixed glass dock's backdrop-filter can actually sample the
            page content behind it. Desktop keeps its own h-screen scroller. */}
        <main className="flex-1 pb-28 md:pb-0 no-scrollbar md:h-screen md:overflow-y-auto w-full relative">
          <PullToRefresh>
            <PagerGate>{children}</PagerGate>
          </PullToRefresh>
        </main>
        <InstallPrompt />
        <KeyboardInset />
        <SmsBridgeGate />
        <ShortcutReconcilerGate />
        <PushRegistration />
        <SheetScrollLock />
        <TourPrompt />
        <NativeSetup />
        <AppBadgeReset />
        <CarryController />
        <BudgetReminderController />
        <BottomDock />
      </div>
    </QuickActionProvider>
    </CurrencyProvider>
    </SyncProvider>
    </TourProvider>
  );
}
