"use client";

import DashboardPage from "@/components/dashboard/DashboardPage";
import ProfilePage from "@/components/profile/ProfilePage";
import BottomNav from "@/components/BottomNav";
import SidebarNav from "@/components/SidebarNav";
import QuickActionDock from "@/components/QuickActionDock";
import { HollySprig } from "@/components/festive/HollySprig";
import { FestiveBackdrop } from "@/components/festive/FestiveBackdrop";
import { CurrencyProvider } from "@/lib/providers/CurrencyProvider";
import { QuickActionProvider } from "@/lib/providers/QuickActionProvider";
import { mockDashboardData } from "@/lib/tour/mockData";

/** /dev/festive → dashboard; /dev/festive?v=profile → profile (with the Festive toggle). */
export function FestivePreview({ view }: { view: "dashboard" | "profile" }) {
  return (
    <CurrencyProvider>
      <QuickActionProvider>
        <div className="relative isolate mx-auto max-w-[480px] min-h-dvh bg-background pb-32">
          <FestiveBackdrop />
          {/* Desktop only (md+): the sidebar nav. */}
          <div className="hidden md:block fixed left-0 top-0 h-full">
            <SidebarNav />
          </div>
          {view === "profile" ? (
            <ProfilePage />
          ) : (
            <>
              <DashboardPage data={mockDashboardData} />
              <div className="px-5 pt-6">
                <h1 className="font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-foreground">
                  Budget
                  <HollySprig className="ml-1.5" />
                </h1>
              </div>
            </>
          )}
        </div>
        {/* BottomNav directly (BottomDock is md:hidden) so the nav pill shows at any width. */}
        <div className="fixed left-1/2 -translate-x-1/2 z-50 flex items-center gap-2" style={{ bottom: 14 }}>
          <BottomNav />
          <QuickActionDock />
        </div>
      </QuickActionProvider>
    </CurrencyProvider>
  );
}
