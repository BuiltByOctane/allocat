"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { useQuickLogSpend } from "@/lib/hooks/useDashboard";
import { useAddBudgetItem } from "@/lib/hooks/useBudget";
import { useDeleteSms } from "@/lib/hooks/useSmsTransactions";
import { useCurrentPeriod } from "@/lib/hooks/useCurrentPeriod";
import { useHaptic } from "@/lib/hooks/useHaptic";
import type { VoiceSpend } from "@/lib/ai/voice/spends";
import { voiceRowsReducer, type VoiceRow } from "./voiceRows";

/**
 * Voice log rows and what the buttons do. Allocate logs through the normal
 * offline-first spend path (applyQuickSpend: IDB + sync queue + ledger row);
 * Create first adds the item (planned 0) to the chosen category; Undo deletes
 * the ledger row, which refunds the item (and, server-side, any linked
 * asset/debt). A key already in flight is ignored, so a double tap logs once.
 */
export function useVoiceRows() {
  const [rows, dispatch] = useReducer(voiceRowsReducer, []);
  const rowsRef = useRef<VoiceRow[]>(rows);
  const inFlight = useRef(new Set<string>());
  const spend = useQuickLogSpend();
  const addItem = useAddBudgetItem();
  const deleteTxn = useDeleteSms();
  const { period } = useCurrentPeriod();
  const haptic = useHaptic();

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const replace = useCallback(
    (spends: VoiceSpend[], sessionId: string) => dispatch({ type: "replace", spends, sessionId }),
    [],
  );

  const setCategory = useCallback(
    (key: string, categoryId: string) => dispatch({ type: "category", key, categoryId }),
    [],
  );

  /**
   * `targetName` is the matched item's name (shown as "Allocated to ...");
   * `categoryId` is the preselected category for a new item when the user did
   * not pick one.
   */
  const allocate = useCallback(
    async (key: string, targetName: string, categoryId?: string) => {
      const row = rowsRef.current.find((r) => r.key === key);
      if (!row || row.state !== "idle" || inFlight.current.has(key)) return;
      const createIn = row.createCategoryId ?? categoryId;
      if (!row.itemId && !createIn) return;
      inFlight.current.add(key);
      dispatch({ type: "pending", key });
      try {
        let itemId = row.itemId;
        if (!itemId) {
          const created = await addItem.mutateAsync({
            categoryId: createIn!,
            name: row.name,
            planned: 0,
            month: period.month,
            year: period.year,
          });
          itemId = created.id;
        }
        const { txnId } = await spend.mutateAsync({ itemId, amount: row.amount, label: row.name });
        haptic.success();
        dispatch({ type: "allocated", key, txnId, itemName: row.itemId ? targetName : row.name });
      } catch (error) {
        console.error("[voice] allocate failed", error);
        haptic.error();
        dispatch({ type: "failed", key });
      } finally {
        inFlight.current.delete(key);
      }
    },
    [addItem, spend, period.month, period.year, haptic],
  );

  const undo = useCallback(
    async (key: string) => {
      const row = rowsRef.current.find((r) => r.key === key);
      if (!row || row.state !== "allocated" || !row.txnId || inFlight.current.has(key)) return;
      inFlight.current.add(key);
      try {
        await deleteTxn.mutateAsync(row.txnId);
        haptic.light();
        dispatch({ type: "undone", key });
      } catch (error) {
        console.error("[voice] undo failed", error);
        haptic.error();
      } finally {
        inFlight.current.delete(key);
      }
    },
    [deleteTxn, haptic],
  );

  /** This recording's spends the model must not return again (allocated or being allocated). */
  const allocatedFor = useCallback(
    (sessionId: string) =>
      rowsRef.current
        .filter((r) => r.state !== "idle" && r.sessionId === sessionId)
        .map((r) => ({ name: r.name, amount: r.amount })),
    [],
  );

  return { rows, replace, allocate, undo, setCategory, allocatedFor };
}
