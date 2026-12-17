"use client";

import DashboardPage from "@/components/dashboard/DashboardPage";
import ProfilePage from "@/components/profile/ProfilePage";
import BottomNav from "@/components/BottomNav";
import SidebarNav from "@/components/SidebarNav";
import { FestiveBackdrop } from "@/components/festive/FestiveBackdrop";
import { CurrencyProvider } from "@/lib/providers/CurrencyProvider";
import { mockDashboardData } from "@/lib/tour/mockData";

/** /dev/festive → Home; /dev/festive?v=profile → Profile (with the Festive toggle). */
export function FestivePreview({ view }: { view: "dashboard" | "profile" }) {
  return (
    <CurrencyProvider>
      <div className="relative isolate flex min-h-dvh w-full max-w-[480px] mx-auto md:max-w-full md:flex-row">
        <FestiveBackdrop />
        <SidebarNav />
        <main className="flex-1 w-full">
          {view === "profile" ? <ProfilePage /> : <DashboardPage data={mockDashboardData} />}
        </main>
      </div>
      <BottomNav />
    </CurrencyProvider>
  );
}
