"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Page, PageHead, Segmented } from "@/components/kit";
import NetWorthScreen from "@/components/net-worth/NetWorthScreen";
import DebtScreen from "@/components/debt/DebtScreen";
import GoalsScreen from "@/components/goals/GoalsScreen";
import { WealthAddSlot, WealthAddProvider } from "./WealthAdd";

export type WealthTab = "net-worth" | "debt" | "goals";
const TABS: { value: WealthTab; label: string }[] = [
  { value: "net-worth", label: "Net worth" },
  { value: "debt", label: "Debt" },
  { value: "goals", label: "Goals" },
];

export function parseWealthTab(v: string | null): WealthTab {
  return v === "debt" || v === "goals" ? v : "net-worth";
}

/** Wealth tab (allocat-design insights.html): Net worth / Debt / Goals. */
export default function WealthPage() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = parseWealthTab(params.get("tab"));

  const setTab = useCallback(
    (next: WealthTab) => {
      const q = new URLSearchParams(params.toString());
      if (next === "net-worth") q.delete("tab");
      else q.set("tab", next);
      const qs = q.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  return (
    <WealthAddProvider>
      <Page tabbed className="wealth">
        <PageHead title="Wealth" actions={<WealthAddSlot />} />
        <Segmented label="Wealth view" options={TABS} value={tab} onChange={setTab} className="wealth-view" />
        <div className="segmented-panel wealth-panel" key={tab}>
          {tab === "net-worth" ? <NetWorthScreen /> : tab === "debt" ? <DebtScreen /> : <GoalsScreen />}
        </div>
      </Page>
    </WealthAddProvider>
  );
}
