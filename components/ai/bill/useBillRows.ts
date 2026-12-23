"use client";

import { useCallback, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useEnqueue } from "@/lib/hooks/useSync";
import { invalidateAfterSpend } from "@/lib/hooks/useDashboard";
import { useAddBudgetItem } from "@/lib/hooks/useBudget";
import { useCategorizeSms, useDeleteSms, useUnallocateSms } from "@/lib/hooks/useSmsTransactions";
import { applyQuickSpend } from "@/lib/hooks/quickSpend";
import { useHaptic } from "@/lib/hooks/useHaptic";
import type { BillCard, BillGroup } from "@/lib/ai/bill/group";
import { getDB } from "@/lib/db";
import { billRowsReducer, stateOf, type GroupState } from "./billRows";
import { writePlan } from "./writePlan";
import { loadLedger } from "./billContext";

export interface MadeItem {
  budgetId: string;
  id: string;
  name: string;
  categoryName: string;
}

/**
 * Bill log row actions. Allocate writes through the offline-first spend path
 * with each line's own date (see writePlan: a bill's rows share the card's
 * write group; statement debits are written one by one, skipping any that
 * reached the ledger since the card was read). A new item is created first,
 * in the group's own cycle, and reused by a retry. If a write fails part way,
 * the row keeps what was written so Undo can remove it.
 */
export function useBillRows() {
  const [rows, dispatch] = useReducer(billRowsReducer, {});
  /** Items Create made on this screen, so a split row can be moved onto one too. */
  const [madeItems, setMadeItems] = useState<MadeItem[]>([]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const inFlight = useRef(new Set<string>());
  /** One write group per bill card, shared by all of its rows. */
  const cardGroups = useRef(new Map<string, string>());
  const qc = useQueryClient();
  const enqueue = useEnqueue();
  const addItem = useAddBudgetItem();
  const categorize = useCategorizeSms();
  const deleteTxn = useDeleteSms();
  const unallocate = useUnallocateSms();
  const haptic = useHaptic();

  const stateOfKey = useCallback((key: string): GroupState => stateOf(rows, key), [rows]);

  /** A row moved to another item forgets the new item it was set to make. */
  const retarget = useCallback((key: string) => dispatch({ type: "retarget", key }), []);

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
      const txnIds: string[] = [];
      const smsIds: string[] = [];
      try {
        let itemId = group.itemId ?? stateOf(rowsRef.current, key).createdItemId;
        if (!itemId) {
          const created = await addItem.mutateAsync({
            categoryId: createIn!,
            name: group.name,
            planned: 0,
            month: group.cycleMonth,
            year: group.cycleYear,
          });
          itemId = created.id;
          dispatch({ type: "created", key, itemId });
          const made: MadeItem = {
            budgetId: group.budgetId,
            id: created.id,
            name: group.name,
            categoryName: group.lines[0]?.cycle?.categories.find((c) => c.id === createIn)?.name ?? group.category,
          };
          setMadeItems((list) => [...list, made]);
        }
        let cardGroup = cardGroups.current.get(cardId);
        if (!cardGroup) {
          cardGroup = crypto.randomUUID();
          cardGroups.current.set(cardId, cardGroup);
        }
        const dates = group.lines.map((l) => l.date).sort();
        const ledger = card.docType === "statement" ? await loadLedger(dates[0], dates[dates.length - 1]) : [];
        for (const step of writePlan(card, group, cardGroup, ledger)) {
          if (step.kind === "sms") {
            // The rules engine or the user may have allocated it meanwhile.
            const sms = await getDB().sms_transactions.get(step.smsId);
            if (sms && sms.status !== "pending") continue;
            await categorize.mutateAsync({ txnId: step.smsId, budgetItemId: itemId });
            smsIds.push(step.smsId);
          } else {
            const { txnId } = await applyQuickSpend(
              { itemId, amount: step.amount, label: step.label, occurredAt: step.occurredAt, groupId: step.groupId },
              { enqueue },
            );
            txnIds.push(txnId);
          }
        }
        dispatch({ type: "allocated", key, txnIds, smsIds });
        return true;
      } catch (error) {
        console.error("[bill] allocate failed", error instanceof Error ? error.message : error);
        // Keep what was written so Undo can take it back; only a clean failure goes back to idle.
        if (txnIds.length || smsIds.length) dispatch({ type: "allocated", key, txnIds, smsIds });
        else dispatch({ type: "failed", key });
        haptic.error();
        return false;
      } finally {
        inFlight.current.delete(key);
      }
    },
    [addItem, categorize, categoryFor, enqueue, haptic],
  );

  /** True when the row was written (a new item with no category picked is not). */
  const allocate = useCallback(
    async (cardId: string, card: BillCard, group: BillGroup): Promise<boolean> => {
      const ok = await allocateOne(cardId, card, group);
      if (ok) haptic.success();
      invalidateAfterSpend(qc);
      return ok;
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

  return { stateOf: stateOfKey, categoryFor, allocate, allocateAll, undo, setCategory, retarget, madeItems };
}
