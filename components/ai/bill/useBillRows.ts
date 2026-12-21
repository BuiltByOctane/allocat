"use client";

import { useCallback, useReducer, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useEnqueue } from "@/lib/hooks/useSync";
import { invalidateAfterSpend } from "@/lib/hooks/useDashboard";
import { useAddBudgetItem } from "@/lib/hooks/useBudget";
import { useCategorizeSms, useDeleteSms, useUnallocateSms } from "@/lib/hooks/useSmsTransactions";
import { applyQuickSpend } from "@/lib/hooks/quickSpend";
import { useHaptic } from "@/lib/hooks/useHaptic";
import type { BillCard, BillGroup } from "@/lib/ai/bill/group";
import { billRowsReducer, stateOf, type GroupState } from "./billRows";

/**
 * Bill log row actions. Allocate writes through the offline-first spend path
 * with each line's own date: a bill row is one ledger row with the group's
 * total; a statement row is one ledger row per debit (or allocates the
 * matching pending SMS row instead). Rows written by one Allocate share a
 * write group, so a later statement sees them as already logged. A new item
 * is created first, in the group's own cycle. Undo removes what was written.
 */
export function useBillRows() {
  const [rows, dispatch] = useReducer(billRowsReducer, {});
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const inFlight = useRef(new Set<string>());
  const qc = useQueryClient();
  const enqueue = useEnqueue();
  const addItem = useAddBudgetItem();
  const categorize = useCategorizeSms();
  const deleteTxn = useDeleteSms();
  const unallocate = useUnallocateSms();
  const haptic = useHaptic();

  const stateOfKey = useCallback((key: string): GroupState => stateOf(rows, key), [rows]);

  const setCategory = useCallback(
    (key: string, categoryId: string) => dispatch({ type: "category", key, categoryId }),
    [],
  );

  /** The category a new item goes into: picked, else the one named like the model's guess. */
  const categoryFor = useCallback((key: string, group: BillGroup): string | null => {
    const picked = stateOf(rowsRef.current, key).createCategoryId;
    if (picked) return picked;
    const cats = group.lines[0]?.cycle?.categories ?? [];
    return cats.find((c) => c.name.toLowerCase() === group.category.toLowerCase())?.id ?? null;
  }, []);

  const allocateOne = useCallback(
    async (cardId: string, card: BillCard, group: BillGroup): Promise<boolean> => {
      const key = `${cardId}:${group.key}`;
      if (stateOf(rowsRef.current, key).state !== "idle" || inFlight.current.has(key)) return false;
      const createIn = group.itemId ? null : categoryFor(key, group);
      if (!group.itemId && !createIn) return false;
      inFlight.current.add(key);
      dispatch({ type: "pending", key });
      try {
        let itemId = group.itemId;
        if (!itemId) {
          const created = await addItem.mutateAsync({
            categoryId: createIn!,
            name: group.name,
            planned: 0,
            month: group.cycleMonth,
            year: group.cycleYear,
          });
          itemId = created.id;
        }
        const groupId = crypto.randomUUID();
        const txnIds: string[] = [];
        const smsIds: string[] = [];
        if (card.docType === "bill") {
          const { txnId } = await applyQuickSpend(
            { itemId, amount: group.total, label: card.merchant ?? group.name, occurredAt: group.lines[0]?.date, groupId },
            { enqueue },
          );
          txnIds.push(txnId);
        } else {
          for (const line of group.lines) {
            const smsId = group.pendingSms[line.key];
            if (smsId) {
              await categorize.mutateAsync({ txnId: smsId, budgetItemId: itemId });
              smsIds.push(smsId);
            } else {
              const { txnId } = await applyQuickSpend(
                { itemId, amount: line.amount, label: line.description, occurredAt: line.date, groupId },
                { enqueue },
              );
              txnIds.push(txnId);
            }
          }
        }
        dispatch({ type: "allocated", key, txnIds, smsIds });
        return true;
      } catch (error) {
        console.error("[bill] allocate failed", error instanceof Error ? error.message : error);
        dispatch({ type: "failed", key });
        haptic.error();
        return false;
      } finally {
        inFlight.current.delete(key);
      }
    },
    [addItem, categorize, categoryFor, enqueue, haptic],
  );

  const allocate = useCallback(
    async (cardId: string, card: BillCard, group: BillGroup) => {
      if (await allocateOne(cardId, card, group)) haptic.success();
      invalidateAfterSpend(qc);
    },
    [allocateOne, haptic, qc],
  );

  const allocateAll = useCallback(
    async (cardId: string, card: BillCard) => {
      let any = false;
      for (const group of card.groups) any = (await allocateOne(cardId, card, group)) || any;
      if (any) haptic.success();
      invalidateAfterSpend(qc);
    },
    [allocateOne, haptic, qc],
  );

  const undo = useCallback(
    async (key: string) => {
      const cur = stateOf(rowsRef.current, key);
      if (cur.state !== "allocated" || inFlight.current.has(key)) return;
      inFlight.current.add(key);
      try {
        for (const id of cur.txnIds) await deleteTxn.mutateAsync(id);
        for (const id of cur.smsIds) await unallocate.mutateAsync(id);
        dispatch({ type: "undone", key });
        invalidateAfterSpend(qc);
      } catch (error) {
        console.error("[bill] undo failed", error instanceof Error ? error.message : error);
        haptic.error();
      } finally {
        inFlight.current.delete(key);
      }
    },
    [deleteTxn, haptic, qc, unallocate],
  );

  return { stateOf: stateOfKey, categoryFor, allocate, allocateAll, undo, setCategory };
}
