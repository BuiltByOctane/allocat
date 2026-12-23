"use client";

import NetWorthPage from "@/components/net-worth/NetWorthPage";
import { Empty } from "@/components/kit";
import { PanelSkeleton } from "@/components/wealth/parts";
import { useNetWorthData } from "@/lib/hooks/useNetWorth";

export default function NetWorthScreen() {
  const { data, isLoading, isError } = useNetWorthData();

  if (isLoading) return <PanelSkeleton />;

  if ((isError || !data)) {
    return (
      <Empty
        icon="solar:cloud-cross-bold"
        title="Couldn't load net worth"
        text="Check your connection and try again."
      />
    );
  }

  const displayData = data!;

  return <NetWorthPage data={displayData} />;
}
