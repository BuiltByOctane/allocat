"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import { useQuery } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { categoryPaint } from "@/components/budget/CategoryRing";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { fitFontSize } from "@/lib/utils/fitText";
import type { SmsTransactionRow } from "@/lib/db";

/** The budget item and category a transaction landed in. */
export interface ItemMeta {
  itemName: string;
  categoryName: string;
  /** Item's own emoji - preferred glyph. */
  emoji: string | null;
  /** Category icon - fallback glyph when the item has no emoji. */
  icon: string | null;
  /** Category colour and position in its budget, for tinting. */
  color: string | null;
  categoryIndex: number;
}

const LOOKUP_KEY = ["transactions", "lookup"] as const;

/** Map budget_item_id → { item, category }, read from IDB. */
async function loadItemLookup(): Promise<Record<string, ItemMeta>> {
  const db = getDB();
  const [items, categories] = await Promise.all([db.budget_items.toArray(), db.categories.toArray()]);
  const catById = new Map(categories.map((c) => [c.id, c]));
  // Position within its own budget, oldest first (same order as Home and Budget).
  const indexById = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const c of [...categories].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const n = seen.get(c.budget_id) ?? 0;
    indexById.set(c.id, n);
    seen.set(c.budget_id, n + 1);
  }
  const lookup: Record<string, ItemMeta> = {};
  for (const it of items) {
    const cat = catById.get(it.category_id);
    lookup[it.id] = {
      itemName: it.name,
      categoryName: cat?.name ?? "",
      emoji: it.emoji ?? null,
      icon: cat?.icon ?? null,
      color: cat?.color ?? null,
      categoryIndex: indexById.get(it.category_id) ?? 0,
    };
  }
  return lookup;
}

export function useItemLookup() {
  return useQuery({ queryKey: LOOKUP_KEY, queryFn: loadItemLookup, staleTime: 0 });
}

/** Category colour (class + style) for an item, as used by tiles and the glow. */
export function itemPaint(meta: ItemMeta) {
  return categoryPaint(meta.categoryName, meta.color, meta.categoryIndex);
}

/** When a transaction happened - its own time, falling back to capture time. */
export function whenOf(txn: SmsTransactionRow): string {
  return txn.occurred_at ?? txn.created_at;
}

export function timeLabel(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
}

export function fullDateLabel(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Details of one transaction. The one sheet for History, a budget item's list
 * and SMS > Allocated, which adds its actions as `children`.
 */
export function TransactionSheet({
  txn,
  onClose,
  nested = false,
  title,
  amountLabel,
  children,
}: {
  /** The open transaction; null closes the sheet. */
  txn: SmsTransactionRow | null;
  onClose: () => void;
  /** Set when opened from inside another sheet. */
  nested?: boolean;
  /** Overrides the label / merchant shown under the amount. */
  title?: string;
  /** Overrides the amount text (defaults to the profile currency). */
  amountLabel?: string;
  children?: ReactNode;
}) {
  const { data: lookup, refetch } = useItemLookup();
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const locale = def.locale;
  const money = (n: number) => fmt(n, { maximumFractionDigits: 0 });

  // Keep the last transaction on screen while the sheet slides away.
  const next = txn ? { txn, title, amountLabel, children } : null;
  const [last, setLast] = useState(next);
  if (next && last?.txn !== next.txn) setLast(next);
  const view = next ?? last;

  // The item may have been renamed or given a new emoji since the last read.
  const openId = txn?.id;
  useEffect(() => {
    if (openId) void refetch();
  }, [openId, refetch]);

  const shown = view?.txn;
  const meta = shown?.budget_item_id ? lookup?.[shown.budget_item_id] : undefined;
  const paint = meta ? itemPaint(meta) : null;
  const amount = view?.amountLabel ?? (typeof shown?.amount === "number" ? money(shown.amount) : "-");
  const Root = nested ? Drawer.NestedRoot : Drawer.Root;

  return (
    <Root repositionInputs={false} open={!!txn} onOpenChange={(open) => !open && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content
          aria-describedby={undefined}
          className={paint ? `sheet sheet--glow ${paint.className}` : "sheet"}
          style={paint?.style}
        >
          <div className="sheet-handle" aria-hidden />
          <div className="sheet-header">
            <Drawer.Close className="icon-btn icon-btn--plain" aria-label="Close">
              <Icon name="solar:close-linear" />
            </Drawer.Close>
          </div>
          {shown && (
            <>
              <div className="sheet-hero">
                <span className={meta?.emoji ? "sheet-hero-icon is-emoji" : "sheet-hero-icon"} aria-hidden>
                  {meta?.emoji ? (
                    meta.emoji
                  ) : (
                    <Icon name={meta ? categoryIcon(meta.icon, meta.categoryName) : "solar:inbox-in-bold"} />
                  )}
                </span>
                <strong className="sheet-hero-amount" style={{ fontSize: fitFontSize(amount, 46, 24, 9) }}>
                  {amount}
                </strong>
                <Drawer.Title className="sheet-hero-title">
                  {view?.title || shown.label || shown.merchant_raw || "Transaction"}
                </Drawer.Title>
                <p className="sheet-hero-meta">
                  {[meta?.categoryName, (shown.source ?? "sms") === "manual" ? "Added by you" : "From SMS"]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <ul className="list list--flush detail-list">
                <DetailRow label="Item" value={meta?.itemName ?? "Unallocated"} />
              </ul>
              <ul className="list list--icons detail-list">
                <DetailRow icon="solar:calendar-linear" label="Date" value={fullDateLabel(whenOf(shown), locale)} />
                <DetailRow icon="solar:clock-circle-linear" label="Time" value={timeLabel(whenOf(shown), locale)} />
                {typeof shown.original_amount === "number" && (
                  <DetailRow icon="solar:bill-list-linear" label="Originally" value={money(shown.original_amount)} />
                )}
              </ul>
              {view?.children}
            </>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Root>
  );
}

function DetailRow({ icon, label, value }: { icon?: SolarIconName; label: string; value: string }) {
  return (
    <li>
      <div className="row">
        {icon ? <Icon name={icon} className="detail-icon" /> : null}
        <span className="row-body">
          <span className="row-title">{label}</span>
        </span>
        <span className="row-value">{value}</span>
      </div>
    </li>
  );
}
