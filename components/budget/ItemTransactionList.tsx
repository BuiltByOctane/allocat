"use client";

import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useItemTransactions } from "@/lib/hooks/useSmsTransactions";
import type { SmsTransactionRow } from "@/lib/db";

/** When a transaction happened — its own time, falling back to capture time. */
function whenOf(txn: SmsTransactionRow): string {
  return txn.occurred_at ?? txn.created_at;
}

/**
 * Per-item transaction history as a kit list (`ul.list > li.row`). Used on the
 * budget item page and inside ItemDetailSheet (SMS / quick-log flows).
 */
export function ItemTransactionList({
  itemId,
  itemEmoji,
  showHeading = true,
  tint,
}: {
  itemId: string;
  /** Item's own display emoji (shown in the row tile when set). */
  itemEmoji?: string | null;
  /** Kept for callers that still pass it; the tile falls back to a receipt glyph. */
  categoryIcon?: string | null;
  /** Show the "Transactions" caption above the list (off on the item page). */
  showHeading?: boolean;
  /** Tile colour (CSS colour); defaults to the brand colour. */
  tint?: string;
}) {
  const { data, isLoading } = useItemTransactions(itemId);
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const txns = data ?? [];

  const when = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString(def.locale, { day: "numeric", month: "short" })} · ${d.toLocaleTimeString(def.locale, {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  };

  const tileStyle = { "--row-color": tint ?? "var(--brand)" } as CSSProperties;

  return (
    <div>
      {showHeading && <h2 className="section-caption">Transactions</h2>}
      <ul className="list">
        {isLoading && txns.length === 0 ? (
          <li className="row row--center muted">Loading…</li>
        ) : txns.length === 0 ? (
          <li className="row row--center muted">No transactions yet.</li>
        ) : (
          txns.map((txn) => (
            <li className="row" key={txn.id}>
              <span className="row-icon row-icon--tint" style={tileStyle}>
                {itemEmoji ? <span className="budget-emoji">{itemEmoji}</span> : <Icon name="solar:bill-list-bold" />}
              </span>
              <span className="row-body">
                <span className="row-title">{txn.label || txn.merchant_raw || "Transaction"}</span>
                <span className="row-subtitle">
                  {when(whenOf(txn))} · {txn.source === "manual" ? "Manual" : "SMS"}
                </span>
              </span>
              {typeof txn.amount === "number" ? <span className="row-amount">{fmt(txn.amount)}</span> : null}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
