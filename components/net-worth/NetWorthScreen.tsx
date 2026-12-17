"use client";

import NetWorthPage from "@/components/net-worth/NetWorthPage";
import { Empty } from "@/components/kit";
import { PanelSkeleton } from "@/components/wealth/parts";
import { useNetWorthData } from "@/lib/hooks/useNetWorth";
import { useTour } from "@/lib/tour/useTour";
import { useTourDriver } from "@/lib/tour/useTourDriver";
import { mockNetWorthData } from "@/lib/tour/mockData";

export default function NetWorthScreen() {
  const { data, isLoading, isError } = useNetWorthData();
  const tour = useTour();
  const tourActive = tour.isPageTourActive("net-worth");
  useTourDriver("net-worth");

  if (isLoading && !tourActive) return <PanelSkeleton />;

  if ((isError || !data) && !tourActive) {
    return (
      <Empty
        icon="solar:cloud-cross-bold"
        title="Couldn't load net worth"
        text="Check your connection and try again."
      />
    );
  }

  const displayData = tourActive ? mockNetWorthData : data!;

  return <NetWorthPage data={displayData} />;
}
