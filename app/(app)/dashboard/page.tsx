"use client";

import DashboardPage, { HomeHead } from "@/components/dashboard/DashboardPage";
import FirstRunChecklist, { useFirstRun } from "@/components/dashboard/FirstRunChecklist";
import { Empty, Page } from "@/components/kit";
import { useDashboardData } from "@/lib/hooks/useDashboard";
import { useTour } from "@/lib/tour/useTour";
import { useTourDriver } from "@/lib/tour/useTourDriver";
import { mockDashboardData } from "@/lib/tour/mockData";

function DashboardSkeleton() {
  return (
    <Page tabbed className="home home-skeleton">
      <div className="page-head" aria-hidden>
        <span className="skel" style={{ width: 180, height: 34 }} />
        <span className="skel" style={{ width: 40, height: 40, borderRadius: 20 }} />
      </div>
      <section className="section" aria-busy="true" aria-label="Loading">
        <div className="card">
          <div className="flex justify-between">
            <span className="skel" style={{ width: 110, height: 36 }} />
            <span className="skel" style={{ width: 70, height: 36 }} />
          </div>
          <span className="skel skel-gauge" />
          <div className="flex justify-between">
            <span className="skel" style={{ width: 90, height: 36 }} />
            <span className="skel" style={{ width: 90, height: 36 }} />
          </div>
        </div>
      </section>
      <section className="section home-log">
        <div className="card quick-log">
          <span className="skel" style={{ height: 52, borderRadius: 14 }} />
          <div className="mt-3.5 flex justify-between">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="skel" style={{ width: 60, height: 88, borderRadius: 19 }} />
            ))}
          </div>
        </div>
      </section>
    </Page>
  );
}

export default function Dashboard() {
  const { data, isLoading, isError, refetch } = useDashboardData();
  const tour = useTour();
  const tourActive = tour.isPageTourActive("dashboard");
  useTourDriver("dashboard");
  const firstRun = useFirstRun(data);

  if (isLoading && !tourActive) return <DashboardSkeleton />;

  if (isError || (!data && !tourActive)) {
    return (
      <Page tabbed className="home">
        <HomeHead />
        <section className="section">
          <Empty
            icon="solar:cloud-cross-bold"
            title="Couldn't load Home"
            text="Check your connection and try again."
            action={{ label: "Try again", onClick: () => void refetch() }}
          />
        </section>
      </Page>
    );
  }

  const displayData = tourActive ? mockDashboardData : data!;

  // While the setup guide is active, show ONLY the guide (not the dashboard
  // underneath) until the user finishes every step or dismisses it.
  if (!tourActive && firstRun.visible) {
    return (
      <Page tabbed className="home">
        <HomeHead />
        <FirstRunChecklist items={firstRun.items} doneCount={firstRun.doneCount} onDismiss={firstRun.dismiss} />
      </Page>
    );
  }

  return <DashboardPage data={displayData} />;
}
