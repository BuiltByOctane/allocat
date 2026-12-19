import { useQuery } from "@tanstack/react-query";
import {
  getActivityLogsForItem,
  getDebtPayments,
} from "@/lib/actions/activity-logs";
import { getDB, type ActivityLogRow } from "@/lib/db";

export function itemActivityKey(itemId: string) {
  return ["item-activity", itemId] as const;
}

export function debtPaymentsKey(debtId: string) {
  return ["debt-payments", debtId] as const;
}

// ─── Per-item activity (transactions in the item sheet) ────────────────────────

async function fetchItemLogs(itemId: string): Promise<ActivityLogRow[]> {
  const db = getDB();

  // IDB-first - instant, offline. Cached logs already carry metadata.itemId.
  const local = (
    await db.activity_logs.orderBy("created_at").reverse().toArray()
  ).filter(
    (l) => (l.metadata as { itemId?: string } | null)?.itemId === itemId
  );

  try {
    const fresh = await getActivityLogsForItem(itemId);
    if (fresh.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await db.activity_logs.bulkPut(fresh as any);
    }
    return fresh as ActivityLogRow[];
  } catch {
    // Offline / fetch failed - fall back to whatever we have cached.
    return local;
  }
}

// ─── Per-debt payment history ──────────────────────────────────────────────────

async function fetchDebtPayments(debtId: string): Promise<ActivityLogRow[]> {
  const db = getDB();

  const isDebtPayment = (l: ActivityLogRow) =>
    (l.metadata as { debtId?: string } | null)?.debtId === debtId &&
    (l.action_type === "debt_payment_made" ||
      l.action_type === "debt_payment_reversed");

  // IDB-first - instant, offline.
  const local = (
    await db.activity_logs.orderBy("created_at").reverse().toArray()
  ).filter(isDebtPayment);

  try {
    const fresh = await getDebtPayments(debtId);
    if (fresh.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await db.activity_logs.bulkPut(fresh as any);
    }
    return fresh as ActivityLogRow[];
  } catch {
    return local;
  }
}

export function useDebtPayments(debtId: string | null) {
  const isReal = !!debtId && !debtId.startsWith("temp_");

  return useQuery({
    queryKey: debtPaymentsKey(debtId ?? "none"),
    queryFn: () => fetchDebtPayments(debtId!),
    enabled: isReal,
    staleTime: 30_000,
  });
}

export function useItemActivity(itemId: string | null, enabled: boolean) {
  const isReal =
    !!itemId && itemId !== "__new__" && !itemId.startsWith("temp_");

  return useQuery({
    queryKey: itemActivityKey(itemId ?? "none"),
    queryFn: () => fetchItemLogs(itemId!),
    enabled: enabled && isReal,
    staleTime: 30_000,
  });
}
