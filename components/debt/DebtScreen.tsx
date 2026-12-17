"use client";

import DebtPage from "@/components/debt/DebtPage";
import { Empty } from "@/components/kit";
import { PanelSkeleton } from "@/components/wealth/parts";
import { useDebtData } from "@/lib/hooks/useDebt";
import { useTour } from "@/lib/tour/useTour";
import { useTourDriver } from "@/lib/tour/useTourDriver";
import { mockDebtData } from "@/lib/tour/mockData";

export default function DebtScreen() {
  const { data, isLoading, isError } = useDebtData();
  const tour = useTour();
  const tourActive = tour.isPageTourActive("debt");
  useTourDriver("debt");

  if (isLoading && !tourActive) return <PanelSkeleton />;

  if (isError && !tourActive) {
    return <Empty icon="solar:cloud-cross-bold" title="Couldn't load debts" text="Check your connection and try again." />;
  }

  const displayData = tourActive ? mockDebtData : (data ?? []);

  return <DebtPage data={displayData} />;
}
