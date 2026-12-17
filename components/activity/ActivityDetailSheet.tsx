"use client";

import { Drawer } from "vaul";
import { Icon } from "@/components/ui/Icon";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import type { ActivityLogRow } from "@/lib/db";
import { ActivityTile, areaOf } from "./ActivityLogItem";

const FRIENDLY_KEYS: Record<string, string> = {
  name: "Name",
  amount: "Amount",
  newBalance: "New Balance",
  running_total: "New Balance",
  assetName: "Asset",
  categoryName: "Category",
  type: "Type",
  principal: "Principal",
  target_amount: "Target",
  current_amount: "Current",
  planned_amount: "Planned",
  actual_amount: "Actual",
  note: "Note",
  itemName: "Item",
  debtName: "Debt",
  goalName: "Goal",
  totalPaid: "Total Paid",
  newTotal: "New Total",
};

function isMoneyKey(key: string): boolean {
  const lower = key.toLowerCase();
  return ["amount", "balance", "total", "principal"].some((part) => lower.includes(part)) || key === "value";
}

interface ActivityDetailSheetProps {
  log: ActivityLogRow | null;
  open: boolean;
  onClose: () => void;
}

export default function ActivityDetailSheet({ log, open, onClose }: ActivityDetailSheetProps) {
  const fmt = useFormatCurrency();
  const { def } = useCurrency();

  const metadataEntries = log
    ? Object.entries(log.metadata as Record<string, unknown>).filter(
        ([k, v]) => FRIENDLY_KEYS[k] !== undefined && v !== null && v !== undefined && v !== "",
      )
    : [];

  const stamp = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString(def.locale, { day: "numeric", month: "short", year: "numeric" })} · ${d.toLocaleTimeString(
      def.locale,
      { hour: "numeric", minute: "2-digit" },
    )}`;
  };

  return (
    <Drawer.Root repositionInputs={false} open={open} onOpenChange={(v) => !v && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content className="sheet activity-sheet" aria-describedby={undefined}>
          <div className="sheet-handle" aria-hidden />
          {log ? (
            <>
              <header className="sheet-header">
                <span className="sheet-kicker">
                  <ActivityTile category={log.category} />
                  {areaOf(log.category).label}
                </span>
                <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
                  <Icon name="solar:close-linear" />
                </Drawer.Close>
              </header>
              <Drawer.Title className="sheet-title activity-sheet-title">{log.title}</Drawer.Title>
              {log.description && log.description !== log.title ? (
                <p className="sheet-text">{log.description}</p>
              ) : null}

              {metadataEntries.length > 0 && (
                <ul className="list list--flush detail-list">
                  {metadataEntries.map(([key, value]) => (
                    <li key={key}>
                      <div className="row">
                        <span className="row-body">
                          <span className="row-title">{FRIENDLY_KEYS[key]}</span>
                        </span>
                        <span className="row-value">
                          {typeof value === "number" && isMoneyKey(key) ? fmt(value) : String(value)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <p className="section-footer sheet-stamp">
                <Icon name="solar:clock-circle-linear" />
                <span>{stamp(log.created_at)}</span>
              </p>
            </>
          ) : (
            <Drawer.Title className="visually-hidden">Activity</Drawer.Title>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
