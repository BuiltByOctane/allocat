"use client";

import DashboardPage from "@/components/dashboard/DashboardPage";
import BottomNav from "@/components/BottomNav";
import { HollySprig } from "@/components/festive/HollySprig";
import { FestiveBackdrop } from "@/components/festive/FestiveBackdrop";
import { FestiveToggle } from "@/components/festive/FestiveToggle";
import { CurrencyProvider } from "@/lib/providers/CurrencyProvider";
import { QuickActionProvider } from "@/lib/providers/QuickActionProvider";
import { mockDashboardData } from "@/lib/tour/mockData";

export function FestivePreview() {
  return (
    <CurrencyProvider>
      <QuickActionProvider>
        <div className="relative isolate mx-auto max-w-[480px] min-h-dvh bg-background pb-32">
          <FestiveBackdrop />
          <DashboardPage data={mockDashboardData} />
          <div className="px-5 pt-6 flex flex-col gap-3">
            <h1 className="font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-foreground">
              Budget
              <HollySprig className="ml-1.5" />
            </h1>
            <FestiveToggle />
          </div>
        </div>
        {/* BottomNav directly (BottomDock is md:hidden) so the lights show at any width. */}
        <div className="fixed left-1/2 -translate-x-1/2 z-50" style={{ bottom: 14 }}>
          <BottomNav />
        </div>
      </QuickActionProvider>
    </CurrencyProvider>
  );
}
