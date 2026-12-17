"use client";

import { Suspense, useEffect } from "react";
import { Empty, Page } from "@/components/kit";
import { useRouter, useSearchParams } from "next/navigation";
import BudgetPage, { type BudgetCreateIntent } from "@/components/budget/BudgetPage";
import { useStartDayGate } from "@/components/budget/useStartDayGate";
import { useBudgetData } from "@/lib/hooks/useBudget";
import { useTour } from "@/lib/tour/useTour";
import { useTourDriver } from "@/lib/tour/useTourDriver";
import { mockBudgetData } from "@/lib/tour/mockData";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { useSync } from "@/lib/hooks/useSync";
import { getStartDayIDB, getStoredPeriodsIDB } from "@/lib/budget/periodIDB";
import { findCoveringBudget, rangeForLabel } from "@/lib/budget/period";

function BudgetSkeleton() {
  return (
    <Page tabbed className="budget budget-skeleton">
      <div className="budget-topbar" aria-hidden>
        <span className="skel" style={{ width: 150, height: 36, borderRadius: 18 }} />
        <span className="skel" style={{ width: 44, height: 24 }} />
      </div>
      <section className="section budget-plan-section" aria-busy="true" aria-label="Loading">
        <div className="card budget-plan-card">
          <div className="flex justify-between">
            <span className="skel" style={{ width: 120, height: 48 }} />
            <span className="skel" style={{ width: 90, height: 48 }} />
          </div>
          <span className="skel" style={{ height: 6, marginTop: 14 }} />
          <span className="skel" style={{ width: 180, height: 16, marginTop: 10 }} />
        </div>
      </section>
      <section className="section">
        <div className="cat-cards">
          {[0, 1, 2].map((i) => (
            <span key={i} className="skel" style={{ flex: "0 0 150px", height: 168, borderRadius: 24 }} />
          ))}
        </div>
      </section>
      <section className="section">
        <span className="skel" style={{ height: 220, borderRadius: 20 }} />
      </section>
    </Page>
  );
}

function BudgetContent() {
  const searchParams = useSearchParams();
  const tour = useTour();
  const tourActive = tour.isPageTourActive("budget");
  useTourDriver("budget");

  const router = useRouter();
  const { isHydrated } = useSync();
  // Held here, not in BudgetPage: picking a start day can change the current
  // label, which shows the skeleton and re-mounts BudgetPage — the picker and
  // the gated action must survive that.
  const startDayGate = useStartDayGate<BudgetCreateIntent>();
  // Default = the budget cycle containing today (the same label prefetch
  // warmed), not the calendar month.
  const { period: current, isLoading: periodLoading } = useCurrentPeriod();

  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const hasParams = !!monthParam && !!yearParam;

  const selectedMonth = monthParam ? parseInt(monthParam, 10) : current.month;
  const selectedYear = yearParam ? parseInt(yearParam, 10) : current.year;

  // An absorbed label (its computed range sits inside a stored budget with
  // another label, e.g. November after October was stretched to Nov 30) has
  // no cycle of its own — show the budget that covers it instead.
  useEffect(() => {
    if (!hasParams || !isHydrated) return;
    let cancelled = false;
    void (async () => {
      const [budgets, startDay] = await Promise.all([getStoredPeriodsIDB(), getStartDayIDB()]);
      if (cancelled) return;
      const range = rangeForLabel({ month: selectedMonth, year: selectedYear }, budgets, startDay);
      const cover = findCoveringBudget(range, budgets);
      if (cover) router.replace(`/budget?month=${cover.month}&year=${cover.year}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasParams, isHydrated, selectedMonth, selectedYear, router]);

  const waitForPeriod = !hasParams && periodLoading;
  const { data, isLoading, isError, refetch } = useBudgetData(selectedMonth, selectedYear, {
    enabled: !waitForPeriod,
  });

  // Without a URL label, wait for the resolved cycle so the calendar-month
  // fallback never fetches (and flashes) the wrong budget.
  if (waitForPeriod && !tourActive) return <><BudgetSkeleton />{startDayGate.sheet}</>;
  if (isLoading && !tourActive) return <><BudgetSkeleton />{startDayGate.sheet}</>;

  if (isError || (!data && !tourActive)) {
    return (
      <Page tabbed className="budget">
        <section className="section">
          <Empty
            icon="solar:wallet-bold"
            title="Couldn't load your budget"
            text="Check your connection and try again."
            action={{ label: "Try again", onClick: () => void refetch() }}
          />
        </section>
        {startDayGate.sheet}
      </Page>
    );
  }

  const displayData = tourActive
    ? { ...mockBudgetData, month: selectedMonth, year: selectedYear }
    : data!;

  return (
    <>
      <BudgetPage
        data={displayData}
        defaultMonth={selectedMonth}
        defaultYear={selectedYear}
        startDayGate={startDayGate}
        demo={tourActive}
      />
      {startDayGate.sheet}
    </>
  );
}

export default function Budget() {
  return (
    <Suspense fallback={<BudgetSkeleton />}>
      <BudgetContent />
    </Suspense>
  );
}
