"use client";

import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import { useWealthDates } from "@/components/wealth/parts";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useDebtPayments } from "@/lib/hooks/useActivityLogs";

/**
 * Per-debt payment log (payments + reversals from activity_logs) as a kit
 * list. Lent money uses the same log, labelled as returns.
 */
export function DebtPaymentHistory({
  debtId,
  tint,
  variant = "debt",
}: {
  debtId: string;
  tint?: string;
  variant?: "debt" | "return";
}) {
  const { data, isLoading } = useDebtPayments(debtId);
  const fmt = useFormatCurrency();
  const dates = useWealthDates();
  const logs = data ?? [];
  const isReturn = variant === "return";

  return (
    <ul className="list" style={tint ? ({ "--row-color": tint } as CSSProperties) : undefined}>
      {logs.length === 0 ? (
        <li className="wealth-empty-row">
          {isLoading ? "Loading…" : isReturn ? "Nothing returned yet." : "No payments yet."}
        </li>
      ) : (
        logs.map((log) => {
          const meta = log.metadata as { amount?: number } | null;
          const amount = Number(meta?.amount) || 0;
          const reversed = log.action_type === "debt_payment_reversed";
          return (
            <li key={log.id}>
              <div className="row">
                <span className="row-icon row-icon--tint">
                  {reversed ? (
                    <Icon name="solar:undo-left-round-bold" />
                  ) : isReturn ? (
                    <Icon name="solar:hand-money-bold" />
                  ) : (
                    <Icon name="solar:banknote-2-bold" />
                  )}
                </span>
                <span className="row-body">
                  <span className="row-title">
                    {reversed ? (isReturn ? "Return reversed" : "Payment reversed") : isReturn ? "Returned" : "Payment"}
                  </span>
                  <span className="row-subtitle">{dates.stamp(new Date(log.created_at))}</span>
                </span>
                <span className={`row-amount wealth-entry-amount${reversed ? " is-muted" : " text-positive"}`}>
                  {reversed ? "−" : "+"}
                  {fmt(amount)}
                </span>
              </div>
            </li>
          );
        })
      )}
    </ul>
  );
}
