"use client";

import { useState, type CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useItemTransactions } from "@/lib/hooks/useSmsTransactions";
import { TransactionSheet, whenOf } from "@/components/transactions/TransactionSheet";
import type { SmsTransactionRow } from "@/lib/db";

/**
 * Per-item transaction history as a kit list (`ul.list > li.row`). Used on the
 * budget item page and inside ItemDetailSheet (SMS / quick-log flows). A tap opens
 * the transaction's details.
 */
export function ItemTransactionList({
  itemId,
  itemEmoji,
  showHeading = true,
  tint,
  nested = false,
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
  /** Set when the list itself sits inside a sheet. */
  nested?: boolean;
}) {
  const { data, isLoading } = useItemTransactions(itemId);
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const txns = data ?? [];
  const [selected, setSelected] = useState<SmsTransactionRow | null>(null);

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
            <li key={txn.id}>
              <button type="button" className="row" aria-haspopup="dialog" onClick={() => setSelected(txn)}>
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
              </button>
            </li>
          ))
        )}
      </ul>
      <TransactionSheet txn={selected} onClose={() => setSelected(null)} nested={nested} />
    </div>
  );
}
