"use client";

import DebtPage from "@/components/debt/DebtPage";
import { Empty } from "@/components/kit";
import { PanelSkeleton } from "@/components/wealth/parts";
import { useDebtData } from "@/lib/hooks/useDebt";

export default function DebtScreen() {
  const { data, isLoading, isError } = useDebtData();

  if (isLoading) return <PanelSkeleton />;

  if (isError) {
    return <Empty icon="solar:cloud-cross-bold" title="Couldn't load debts" text="Check your connection and try again." />;
  }

  const displayData = data ?? [];

  return <DebtPage data={displayData} />;
}
