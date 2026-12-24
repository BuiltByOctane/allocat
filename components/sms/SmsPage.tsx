"use client";

import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Callout, Empty, IconBtn, NavBar, Page, PageHead, Section, Segmented } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { describeMerchant, initials, suggestedItemId } from "@/lib/sms/display";
import { formatCurrency } from "@/lib/number-format";
import {
  usePendingSms,
  useCategorizeSms,
  useIgnoreSms,
  useDeleteSms,
  useUnallocateSms,
  useRecategorizeSms,
  useReportSmsMistake,
  useBlocklist,
  useUnblockSms,
  useMonthAllocations,
  useMerchantRules,
} from "@/lib/hooks/useSmsTransactions";
import { matchMerchantRule } from "@/lib/sms/match";
import { useAddBudgetItem } from "@/lib/hooks/useBudget";
import { useSplitTransaction } from "@/lib/hooks/useSplitTransaction";
import type { SplitPartDraft } from "@/lib/sms/split";
import {
  ItemDetailSheet,
  NEW_ITEM_ID,
} from "@/components/budget/ItemDetailSheet";
import { AllocateSheet, ItemTile } from "@/components/sms/AllocateSheet";
import { TransactionSheet, itemPaint, useItemLookup } from "@/components/transactions/TransactionSheet";
import {
  ALLOCATE_PICKER_KEY,
  useAllocatePicker,
  useLinkTargets,
} from "@/lib/hooks/useAllocatePicker";
import type { SmsTransactionRow } from "@/lib/db";
import { useCurrentPeriod, usePeriodNavigator } from "@/lib/hooks/useCurrentPeriod";
import { formatPeriodLabel, type ResolvedPeriod } from "@/lib/budget/period";
import { Capacitor } from "@capacitor/core";
import { ShortcutSetup } from "@/components/sms/ShortcutSetup";
import { isIosDevice, IOS_SHORTCUT_URL } from "@/lib/shortcut/config";
import { useAppFlags } from "@/lib/hooks/useAppFlags";

function money(row: SmsTransactionRow): string {
  if (typeof row.amount !== "number") return "-";
  return formatCurrency(row.amount, {
    code: row.currency ?? "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

/** "5 Dec · 11:40 am" in the given locale, or null when the SMS had no time. */
function txnDate(row: SmsTransactionRow, locale?: string): string | null {
  if (!row.occurred_at) return null;
  const d = new Date(row.occurred_at);
  if (isNaN(d.getTime())) return null;
  return `${d.toLocaleDateString(locale, { day: "numeric", month: "short" })} · ${d.toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

function sourceLabel(row: SmsTransactionRow): string {
  return (row.source ?? "sms") === "manual" ? "Manual" : "SMS";
}

type Tab = "pending" | "allocated" | "blocked";

/** A delete / not-a-transaction waiting on the user's confirm. */
type PendingConfirm = { kind: "delete" | "report"; txn: SmsTransactionRow } | null;

export default function SmsPage() {
  const qc = useQueryClient();
  const { data: pending, isLoading } = usePendingSms();
  const { data: itemLookup } = useItemLookup();
  const categorize = useCategorizeSms();
  const split = useSplitTransaction();
  const splittingRef = useRef(false);
  const ignore = useIgnoreSms();
  const del = useDeleteSms();
  const unallocate = useUnallocateSms();
  const recategorize = useRecategorizeSms();
  const report = useReportSmsMistake();
  const { data: blocklist } = useBlocklist();
  const unblock = useUnblockSms();
  const { data: merchantRules } = useMerchantRules();
  const addItem = useAddBudgetItem();

  const { def } = useCurrency();
  const locale = def.locale;
  const [tab, setTab] = useState<Tab>("pending");
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  // Allocated row whose action sheet (edit / delete / not a transaction) is open.
  const [actionTxn, setActionTxn] = useState<SmsTransactionRow | null>(null);

  // iPhone web/PWA users get the Shortcuts-based capture setup instead of the
  // Android SMS permission flow. Resolved after mount (navigator is client-only).
  const { sms_enabled } = useAppFlags();
  const [iosSetup, setIosSetup] = useState<{ show: boolean; open: boolean }>({
    show: false,
    open: false,
  });
  useEffect(() => {
    if (Capacitor.isNativePlatform() || !isIosDevice()) return;
    const open = new URLSearchParams(window.location.search).get("setup") === "ios";
    // Until the shared shortcut is published, the card is reachable only via
    // the explicit ?setup=ios link (the guide page / testing), not shown to all.
    if (!IOS_SHORTCUT_URL && !open) return;
    // Client-only platform detection; can't run during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIosSetup({ show: true, open });
  }, []);
  // The categorized txn being moved/renamed via the reallocate sheet.
  const [reallocTxn, setReallocTxn] = useState<SmsTransactionRow | null>(null);

  const { data: pickerData } = useAllocatePicker();

  // The current budget cycle (start day 1 ⇒ the calendar month).
  const { period: currentPeriod, startDay } = useCurrentPeriod();
  const { step: stepPeriod } = usePeriodNavigator();
  const { month, year } = currentPeriod;

  // Allocated tab's cycle scope - null follows the current cycle. A txn belongs
  // to the cycle of the BUDGET ITEM it's allocated to (authoritative), not its
  // occurred_at; see lib/sms/monthAllocations.ts for the grouping rules.
  const [allocOverride, setAllocOverride] = useState<ResolvedPeriod | null>(null);
  const allocPeriod = allocOverride ?? currentPeriod;
  const isCurrentAllocPeriod =
    allocPeriod.start === currentPeriod.start && allocPeriod.end === currentPeriod.end;
  const { data: allocGroups } = useMonthAllocations(
    allocPeriod.month,
    allocPeriod.year,
    allocPeriod,
  );
  function shiftAllocPeriod(delta: 1 | -1) {
    void stepPeriod(allocPeriod, delta).then(setAllocOverride);
  }

  // Allocate sheet (existing-item flow) + create flow (new item).
  const [allocateTxn, setAllocateTxn] = useState<SmsTransactionRow | null>(null);
  // `splitPartIndex` set ⇒ the item is for a split part: create it, hand it
  // back to the still-open split view, and allocate nothing here.
  const [createFlow, setCreateFlow] = useState<{
    txn: SmsTransactionRow;
    categoryId: string;
    splitPartIndex?: number;
  } | null>(null);
  // Item created from the split view, applied once by SplitParts (stable identity).
  const [splitItemOverride, setSplitItemOverride] = useState<
    { index: number; itemId: string } | undefined
  >(undefined);

  // Surfaced when an allocate (from the sheet or a notification deep-link) fails
  // - AllocateSheet doesn't catch rejections itself, so a dead "Allocate" button
  // would otherwise give no feedback. Cleared whenever a flow (re)starts.
  const [allocError, setAllocError] = useState<string | null>(null);

  // Retry-safety for the create-new flow: once an item is created for a given
  // create flow, remember its id so a retry (e.g. after a transient categorize
  // failure) reuses it instead of inserting a duplicate budget item. Keyed by
  // the flow's txn id so a different transaction starts fresh.
  const createdItemRef = useRef<{ flowTxnId: string; itemId: string } | null>(
    null,
  );

  // Asset/debt link targets for the full item editor (loaded once).
  const linkTargets = useLinkTargets();

  // Deep link from a notification:
  //   /sms?txn=<id>                         → open allocate sheet
  //   /sms?dedupe=<key>                      → open allocate sheet (find by dedupe)
  //   /sms?dedupe=<key>&item=<id>&apply=1    → one-tap allocate (action button)
  const handledDeepLink = useRef(false);
  useEffect(() => {
    if (handledDeepLink.current) return;
    if (!pending) return;
    const params = new URLSearchParams(window.location.search);
    const txnId = params.get("txn");
    const dedupe = params.get("dedupe");
    const item = params.get("item");
    const apply = params.get("apply") === "1";

    const target = txnId
      ? pending.find((t) => t.id === txnId)
      : dedupe
        ? pending.find((t) => t.dedupe_key === dedupe)
        : undefined;
    if (!target) return;

    handledDeepLink.current = true;
    if (apply && item) {
      // One-tap allocate straight from the notification action button. On
      // failure (e.g. a stale captured txn id), fall back to opening the sheet
      // so the user can retry instead of the tap silently doing nothing.
      const t = target;
      void (async () => {
        try {
          await categorize.mutateAsync({
            txnId: t.id,
            budgetItemId: item,
            rememberRule: true,
          });
        } catch (err) {
          console.error("[SmsPage] deep-link allocate failed:", err);
          setAllocError(
            err instanceof Error ? err.message : "Couldn't allocate. Try again.",
          );
          setAllocateTxn(t);
        }
      })();
      return;
    }
    // Syncing an external deep-link (notification URL) into state on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAllocateTxn(target);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAllocate(
    budgetItemId: string,
    remember: boolean,
    label?: string | null,
    amount?: number,
  ) {
    if (!allocateTxn) return;
    setAllocError(null);
    try {
      await categorize.mutateAsync({
        txnId: allocateTxn.id,
        budgetItemId,
        rememberRule: remember,
        label: label ?? null,
        ...(amount !== undefined ? { amount } : {}),
      });
      setAllocateTxn(null);
    } catch (err) {
      // Keep the sheet open so the user can retry; surface the reason.
      console.error("[SmsPage] allocate failed:", err);
      setAllocError(
        err instanceof Error ? err.message : "Couldn't allocate. Try again.",
      );
    }
  }

  async function handleSplit(
    parts: SplitPartDraft[],
    label: string | null,
    total: number,
  ) {
    // isPending flips a render late; two fast taps would both pass applySplit's
    // async pending check and write the split twice. Guard synchronously.
    if (!allocateTxn || splittingRef.current) return;
    splittingRef.current = true;
    setAllocError(null);
    try {
      await split.mutateAsync({
        sourceTxnId: allocateTxn.id,
        total,
        label,
        parts,
      });
      setAllocateTxn(null);
    } catch (err) {
      console.error("[SmsPage] split failed:", err);
      setAllocError(
        err instanceof Error ? err.message : "Couldn't split. Try again.",
      );
    }
    // Not a `finally`: React Compiler bails on try/finally, which would turn
    // off its lints for this whole component.
    splittingRef.current = false;
  }

  // Create-new from inside the split view: the allocate sheet stays open (it
  // holds the split's state) and the item editor stacks on top of it.
  function handleSplitCreateNew(categoryId: string, partIndex: number) {
    if (!allocateTxn) return;
    setAllocError(null);
    createdItemRef.current = null;
    setCreateFlow({ txn: allocateTxn, categoryId, splitPartIndex: partIndex });
  }

  // Move an already-categorized txn to a different item and/or rename it.
  async function handleReallocate(
    budgetItemId: string,
    remember: boolean,
    label?: string | null,
    amount?: number,
  ) {
    if (!reallocTxn) return;
    setAllocError(null);
    // Touch rules only on a change: tick → learn, or re-point when moved;
    // untick → forget. An unchanged checkbox on a plain rename is a no-op.
    const wasRemembered = !!ruleFor(reallocTxn);
    const moved = budgetItemId !== reallocTxn.budget_item_id;
    const rememberChange =
      remember && (!wasRemembered || moved)
        ? true
        : !remember && wasRemembered
          ? false
          : undefined;
    try {
      await recategorize.mutateAsync({
        txnId: reallocTxn.id,
        newBudgetItemId: budgetItemId,
        label: label ?? null,
        ...(amount !== undefined ? { amount } : {}),
        ...(rememberChange !== undefined ? { remember: rememberChange } : {}),
      });
      setReallocTxn(null);
    } catch (err) {
      console.error("[SmsPage] reallocate failed:", err);
      setAllocError(
        err instanceof Error ? err.message : "Couldn't update. Try again.",
      );
    }
  }

  // One tap from the "Looks like …" suggestion on a pending card.
  async function allocateSuggested(txn: SmsTransactionRow, budgetItemId: string) {
    setAllocError(null);
    try {
      await categorize.mutateAsync({ txnId: txn.id, budgetItemId, rememberRule: true });
    } catch (err) {
      console.error("[SmsPage] suggested allocate failed:", err);
      setAllocError(err instanceof Error ? err.message : "Couldn't allocate. Try again.");
      setAllocateTxn(txn);
    }
  }

  async function handleDelete(txn: SmsTransactionRow) {
    setAllocError(null);
    try {
      await del.mutateAsync(txn.id);
    } catch (err) {
      console.error("[SmsPage] delete failed:", err);
      setAllocError(err instanceof Error ? err.message : "Couldn't delete. Try again.");
    }
  }

  async function handleReport(txn: SmsTransactionRow) {
    setAllocError(null);
    try {
      const res = await report.mutateAsync(txn.id);
      // Rows captured before the template signature was stored have nothing left
      // to key a block on (the SMS body is device-only and is gone once the row
      // synced). The transaction is removed either way - say so rather than
      // implying future ones are blocked.
      if (!res.blocked) {
        setAllocError(
          "Removed this transaction, but this one is too old to block by kind. The next SMS like it can be reported and will stick.",
        );
      }
    } catch (err) {
      console.error("[SmsPage] report failed:", err);
      setAllocError(err instanceof Error ? err.message : "Couldn't update. Try again.");
    }
  }

  function handleCreateNew(categoryId: string) {
    const txn = allocateTxn;
    setAllocateTxn(null);
    setAllocError(null);
    // Fresh flow → drop any item memo from a previous create flow.
    createdItemRef.current = null;
    if (txn) setCreateFlow({ txn, categoryId });
  }

  // Create the new item, then allocate the transaction to it. Routing the
  // spend through categorize (not the item's actual_amount) is what cascades
  // to a linked asset/debt. Thrown errors surface in the ItemDetailSheet.
  //
  // Retry-safe: the item is created at most once per create flow. If a retry
  // reaches here (e.g. the first categorize failed), we reuse the already-created
  // item id instead of inserting a duplicate. categorize itself resolves a stale
  // (temp→real rewritten) txn id, so the happy path now allocates exactly once.
  async function handleCreateItem(data: {
    name: string;
    planned_amount: number;
    link_type?: "asset" | "debt" | null;
    link_id?: string | null;
  }) {
    if (!createFlow) return;
    const link =
      data.link_type && data.link_id
        ? { link_type: data.link_type, link_id: data.link_id }
        : null;

    const memo = createdItemRef.current;
    let itemId: string;
    if (memo && memo.flowTxnId === createFlow.txn.id) {
      itemId = memo.itemId;
    } else {
      const created = await addItem.mutateAsync({
        categoryId: createFlow.categoryId,
        name: data.name,
        planned: data.planned_amount,
        link,
        month,
        year,
      });
      itemId = created.id;
      createdItemRef.current = { flowTxnId: createFlow.txn.id, itemId };
    }

    if (createFlow.splitPartIndex !== undefined) {
      setSplitItemOverride({ index: createFlow.splitPartIndex, itemId });
      qc.invalidateQueries({ queryKey: ALLOCATE_PICKER_KEY });
      createdItemRef.current = null;
      return;
    }

    // If categorize throws, the memo above survives so a retry reuses the item.
    await categorize.mutateAsync({
      txnId: createFlow.txn.id,
      budgetItemId: itemId,
      rememberRule: true,
    });

    // Allocated successfully - drop the memo so a later flow can't reuse a stale
    // id. ItemDetailSheet closes itself (calls onClose → setCreateFlow(null)).
    qc.invalidateQueries({ queryKey: ALLOCATE_PICKER_KEY });
    createdItemRef.current = null;
  }

  const createMeta = createFlow
    ? pickerData?.metaById[createFlow.categoryId]
    : undefined;

  const allocCount = allocGroups?.reduce((s, g) => s + g.txns.length, 0);

  /** The remembered rule (if any) that auto-allocates this txn's merchant. */
  function ruleFor(txn: SmsTransactionRow) {
    if (!txn.merchant_normalized || !merchantRules?.length) return null;
    return matchMerchantRule(txn.merchant_normalized, merchantRules);
  }
  const allocMonthLabel = formatPeriodLabel(allocPeriod, startDay);

  const pickerItems = pickerData?.items ?? [];
  const pickerById = new Map(pickerItems.map((it) => [it.id, it]));
  const pickableIds = new Set(pickerById.keys());
  const pendingCount = pending?.length ?? 0;
  const blockedCount = blocklist?.length ?? 0;

  const count = (n: number | undefined) => (n ? <span>{n}</span> : null);

  return (
    <Page className="sms">
      <NavBar backHref="/profile" />
      <PageHead title="Transactions" />

      {sms_enabled && iosSetup.show && <ShortcutSetup defaultOpen={iosSetup.open} />}

      <div id="sms-tabs">
        <Segmented<Tab>
          label="Transactions shown"
          value={tab}
          onChange={setTab}
          options={[
            { value: "pending", label: <>Pending{count(isLoading ? undefined : pendingCount)}</> },
            { value: "allocated", label: <>Allocated{count(allocCount)}</> },
            { value: "blocked", label: <>Blocked{count(blockedCount)}</> },
          ]}
        />
      </div>

      {/* Pending - one card per SMS spend still to sort */}
      {tab === "pending" && (
        <div className="sms-panel segmented-panel" id="sms-list">
          {allocError && (
            <Callout tone="danger" icon="solar:danger-triangle-bold">
              {allocError}
            </Callout>
          )}
          {isLoading ? (
            <div className="skel-stack" aria-busy="true" aria-label="Loading">
              <span className="skel" style={{ height: 150, borderRadius: 24 }} />
              <span className="skel" style={{ height: 150, borderRadius: 24 }} />
            </div>
          ) : pendingCount === 0 ? (
            <Empty
              icon="solar:inbox-linear"
              title="Nothing to allocate"
              text={`When a bank or UPI payment SMS arrives, AlloCat lists it here so you can drop it into a budget item.${
                iosSetup.show ? " On iPhone, set up auto-capture above." : " (Android app, or iPhone via Shortcuts.)"
              }`}
            />
          ) : (
            <div className="sms-stack">
              {pending!.map((txn) => {
                const { name, upi } = describeMerchant(txn.merchant_raw);
                const when = txnDate(txn, locale);
                const meta = [when, upi ? "UPI transfer" : sourceLabel(txn)].filter(Boolean).join(" · ");
                const suggestId = suggestedItemId(txn.merchant_normalized, txn.merchant_raw, merchantRules, pickableIds);
                const suggest = suggestId ? pickerById.get(suggestId) : undefined;
                const openSheet = () => {
                  setAllocError(null);
                  setAllocateTxn(txn);
                };
                return (
                  <article key={txn.id} className="card sms-card">
                    <div className="sms-card-top">
                      <span className="sms-avatar" aria-hidden>
                        {initials(name)}
                      </span>
                      <span className="row-body">
                        <span className="row-title row-title--strong sms-name">{name}</span>
                        {meta && <span className="row-subtitle">{meta}</span>}
                      </span>
                      <span className="sms-amount">{money(txn)}</span>
                    </div>

                    {suggest ? (
                      <div className="sms-suggest">
                        <ItemTile item={suggest} />
                        <span className="sms-suggest-text">
                          <span className="sms-suggest-label">Looks like</span>
                          <span className="sms-suggest-name">{suggest.itemName}</span>
                        </span>
                        <button
                          type="button"
                          className="btn btn--sm btn--primary sms-suggest-allocate"
                          disabled={categorize.isPending}
                          onClick={() => void allocateSuggested(txn, suggest.id)}
                        >
                          Allocate
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="btn btn--primary sms-choose" onClick={openSheet}>
                        Choose item
                      </button>
                    )}

                    <div className="sms-more">
                      {suggest && (
                        <button type="button" className="sms-link sms-other" onClick={openSheet}>
                          Choose another item
                        </button>
                      )}
                      <span className="sms-quiet">
                        <button type="button" className="sms-link" onClick={() => ignore.mutate(txn.id)}>
                          Ignore
                        </button>
                        <button
                          type="button"
                          className="sms-link sms-block"
                          disabled={report.isPending}
                          onClick={() => setPendingConfirm({ kind: "report", txn })}
                        >
                          Not a spend
                        </button>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <p className="section-footer sms-footnote">Spends from SMS land here for one-tap budgeting.</p>
        </div>
      )}

      {/* Allocated - grouped by the budget item each spend landed in */}
      {tab === "allocated" && (
        <div className="sms-panel sms-allocated segmented-panel">
          {allocError && (
            <Callout tone="danger" icon="solar:danger-triangle-bold">
              {allocError}
            </Callout>
          )}
          {/* A txn belongs to the cycle of the budget item it's allocated to,
              not its own SMS timestamp. Forward nav caps at the current cycle. */}
          <div className="sms-period">
            <IconBtn
              icon="solar:alt-arrow-left-linear"
              label="Previous cycle"
              size="sm"
              onClick={() => shiftAllocPeriod(-1)}
            />
            <span className="sms-period-label">{allocMonthLabel}</span>
            <IconBtn
              icon="solar:alt-arrow-right-linear"
              label="Next cycle"
              size="sm"
              disabled={isCurrentAllocPeriod}
              onClick={() => shiftAllocPeriod(1)}
            />
          </div>

          {!allocGroups || allocGroups.length === 0 ? (
            <Empty
              icon="solar:inbox-linear"
              title={isCurrentAllocPeriod ? "No allocated spends yet" : "Nothing allocated this cycle"}
              text="Once you allocate a transaction from the Pending tab, it shows here with the budget item it landed in."
            />
          ) : (
            allocGroups.map((group) => {
              const tileItem = group.item
                ? { emoji: null, icon: group.item.icon, categoryName: group.item.categoryName }
                : { emoji: null, icon: null, categoryName: "" };
              return (
                <Section key={group.itemId}>
                  <h2 className="section-caption sms-group-head">
                    {group.item?.itemName ?? "Unknown / deleted item"}
                    {group.item?.categoryName ? <span>{group.item.categoryName}</span> : null}
                  </h2>
                  <ul className="list">
                    {group.txns.map((txn) => {
                      const title = txn.label || describeMerchant(txn.merchant_raw).name;
                      const rowMeta = txn.budget_item_id ? itemLookup?.[txn.budget_item_id] : undefined;
                      const paint = rowMeta ? itemPaint(rowMeta) : null;
                      const sub = [txnDate(txn, locale), sourceLabel(txn)].filter(Boolean).join(" · ");
                      return (
                        <li key={txn.id}>
                          <div className="row">
                            <ItemTile
                              item={rowMeta ?? pickerById.get(txn.budget_item_id ?? "") ?? tileItem}
                              className={paint?.className}
                              style={paint?.style}
                            />
                            <button
                              type="button"
                              className="row-body sms-row-open"
                              aria-haspopup="dialog"
                              onClick={() => {
                                setAllocError(null);
                                setActionTxn(txn);
                              }}
                            >
                              <span className="row-title">{title}</span>
                              <span className="row-subtitle">{sub}</span>
                            </button>
                            <span className="sms-trail">
                              <span className="row-amount">{money(txn)}</span>
                              <button type="button" className="sms-undo" onClick={() => unallocate.mutate(txn.id)}>
                                Unallocate
                              </button>
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Section>
              );
            })
          )}
        </div>
      )}

      {/* Blocked - "not a transaction" SMS kinds, with unblock */}
      {tab === "blocked" && (
        <div className="sms-panel segmented-panel">
          {blockedCount === 0 ? (
            <Empty
              icon="solar:inbox-linear"
              title="No blocked SMS types"
              text="When you tap Not a spend on a message, that kind of SMS is blocked and listed here so you can undo it."
            />
          ) : (
            <>
              <ul className="list">
                {blocklist!.map((b) => {
                  const created = new Date(b.created_at);
                  const when = isNaN(created.getTime())
                    ? null
                    : created.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
                  return (
                    <li key={b.id}>
                      <div className="row">
                        <span className="row-icon tone-gray">
                          <Icon name="solar:forbidden-circle-bold" />
                        </span>
                        <span className="row-body">
                          <span className="row-title">{b.sample_label || "Blocked message"}</span>
                          {when && <span className="row-subtitle">Blocked {when}</span>}
                        </span>
                        <button
                          type="button"
                          className="btn btn--sm btn--tinted"
                          disabled={unblock.isPending}
                          onClick={() => unblock.mutate(b.id)}
                        >
                          Unblock
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="section-footer">
                Unblocking lets future messages of this type be tracked again. Already removed transactions will
                not return.
              </p>
            </>
          )}
        </div>
      )}

      {/* Allocated row actions */}
      <TransactionSheet
        txn={actionTxn}
        onClose={() => setActionTxn(null)}
        title={actionTxn ? actionTxn.label || describeMerchant(actionTxn.merchant_raw).name : undefined}
        amountLabel={actionTxn ? money(actionTxn) : undefined}
      >
        {actionTxn && (
          <ul className="list">
            {/* Edit/Move only for the current cycle - its picker offers
                current-cycle targets, so it can't move a past txn correctly. */}
            {isCurrentAllocPeriod && (
              <li>
                <button
                  type="button"
                  className="row"
                  onClick={() => {
                    const t = actionTxn;
                    setActionTxn(null);
                    setReallocTxn(t);
                  }}
                >
                  <span className="row-icon tone-blue">
                    <Icon name="solar:pen-2-bold" />
                  </span>
                  <span className="row-body">
                    <span className="row-title">Edit or move</span>
                    <span className="row-subtitle">Rename it or pick another item</span>
                  </span>
                  <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                </button>
              </li>
            )}
            <li>
              <button
                type="button"
                className="row"
                onClick={() => {
                  unallocate.mutate(actionTxn.id);
                  setActionTxn(null);
                }}
              >
                <span className="row-icon tone-gray">
                  <Icon name="solar:inbox-in-bold" />
                </span>
                <span className="row-body">
                  <span className="row-title">Unallocate</span>
                  <span className="row-subtitle">Send it back to Pending</span>
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="row row--danger"
                onClick={() => {
                  const t = actionTxn;
                  setActionTxn(null);
                  setPendingConfirm({ kind: "report", txn: t });
                }}
              >
                <span className="row-icon tone-orange">
                  <Icon name="solar:forbidden-circle-bold" />
                </span>
                <span className="row-body">
                  <span className="row-title">Not a transaction</span>
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="row row--danger"
                onClick={() => {
                  const t = actionTxn;
                  setActionTxn(null);
                  setPendingConfirm({ kind: "delete", txn: t });
                }}
              >
                <span className="row-icon tone-red">
                  <Icon name="solar:trash-bin-trash-bold" />
                </span>
                <span className="row-body">
                  <span className="row-title">Delete</span>
                </span>
              </button>
            </li>
          </ul>
        )}
      </TransactionSheet>

      <ConfirmDrawer
        isOpen={!!pendingConfirm}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => {
          const c = pendingConfirm;
          setPendingConfirm(null);
          if (!c) return;
          if (c.kind === "delete") void handleDelete(c.txn);
          else void handleReport(c.txn);
        }}
        title={pendingConfirm?.kind === "delete" ? "Delete this transaction?" : "Stop tracking this kind of SMS?"}
        description={
          pendingConfirm?.kind === "delete"
            ? "Its amount will be removed from the budget."
            : "This transaction is removed and future messages like it are ignored. You can undo it from Blocked."
        }
        confirmText={pendingConfirm?.kind === "delete" ? "Delete" : "Not a spend"}
      />

      {/* Allocate flow - pick an existing item, or jump to create-new */}
      <AllocateSheet
        txn={allocateTxn}
        amountLabel={allocateTxn ? money(allocateTxn) : ""}
        amount={allocateTxn && typeof allocateTxn.amount === "number" ? allocateTxn.amount : null}
        items={pickerItems}
        categories={pickerData?.categories ?? []}
        onAllocate={handleAllocate}
        onCreateNew={handleCreateNew}
        onClose={() => setAllocateTxn(null)}
        isPending={categorize.isPending || split.isPending}
        onSplit={handleSplit}
        onSplitCreateNew={handleSplitCreateNew}
        splitItemOverride={splitItemOverride}
      />

      {/* Reallocate flow - move/rename an already-allocated txn */}
      <AllocateSheet
        txn={reallocTxn}
        amountLabel={reallocTxn ? money(reallocTxn) : ""}
        amount={reallocTxn && typeof reallocTxn.amount === "number" ? reallocTxn.amount : null}
        items={pickerItems}
        categories={pickerData?.categories ?? []}
        onAllocate={handleReallocate}
        onCreateNew={() => {}}
        onClose={() => setReallocTxn(null)}
        isPending={recategorize.isPending}
        mode="reallocate"
        initialRemember={reallocTxn ? !!ruleFor(reallocTxn) : false}
      />

      {/* Create-new item - full editor, scoped to the chosen category */}
      <ItemDetailSheet
        item={
          createFlow && createMeta
            ? {
                id: NEW_ITEM_ID,
                name:
                  createFlow.splitPartIndex !== undefined
                    ? ""
                    : (createFlow.txn.merchant_raw ?? ""),
                planned: 0,
                actual: 0,
                is_completed: false,
                notes: null,
              }
            : null
        }
        category={{
          name: createMeta?.name ?? "",
          icon: createMeta?.icon ?? null,
          type: createMeta?.type ?? null,
          allocation: createMeta?.allocation ?? 0,
          otherItemsPlanned: createMeta?.plannedTotal ?? 0,
        }}
        linkTargets={linkTargets}
        hideActual
        onClose={() => {
          // Abandoning (or finishing) the flow drops the create-item memo.
          createdItemRef.current = null;
          setCreateFlow(null);
        }}
        onCreate={handleCreateItem}
        onSave={async () => {}}
        onDelete={() => {}}
      />
    </Page>
  );
}
