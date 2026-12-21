"use server";

import { createClient, getAuthedUser } from "@/lib/supabase/server";
import type { LedgerRow } from "@/lib/ai/bill/dedupe";
import { quickLogSpend, reverseSpend } from "@/lib/actions/budget";
import { notifyUser } from "@/lib/server/push-notify";
import { logActivity, getUserCurrency, fmt } from "@/lib/server/activity-logger";
import {
  normalizeMerchant,
  matchMerchantRules,
  type MerchantRule,
} from "@/lib/sms/match";
import { selectRuleForPeriod } from "@/lib/sms/resolveRuleItem";
import { loadPeriodContext } from "@/lib/server/sms-period";
import {
  isAmountEdited,
  effectiveAmount,
  nextOriginalAmount,
} from "@/lib/sms/amountDelta";
import {
  MAX_BULK_INGEST,
  type BulkIngestOutcome,
} from "@/lib/sms/bulkIngest";

import { roundMoney, type SplitTxnPayload, type SplitResult } from "@/lib/sms/split";

/** Notify when a category crosses 90% / 100% of its allocation. */
const NEAR_LIMIT_RATIO = 0.9;

async function getAuthed() {
  const supabase = await createClient();
  const user = await getAuthedUser();
  if (!user) throw new Error("Unauthorized");
  return { supabase, user };
}

type Supa = Awaited<ReturnType<typeof createClient>>;


export interface IngestSmsInput {
  /**
   * Raw SMS body / sender are intentionally NOT sent from the client (kept
   * on-device). Declared optional only for the dev harness; never persisted.
   */
  raw?: string;
  sender?: string | null;
  amount: number | null;
  currency?: string | null;
  merchantRaw?: string | null;
  direction?: "debit" | "credit" | null;
  /** ISO date/timestamp string. */
  occurredAt?: string | null;
  dedupeKey: string;
  /**
   * One-way hash of the SMS *template* (sender + masked skeleton). If the user
   * has reported this template as wrongly captured, the server no-ops the ingest.
   */
  templateKey?: string | null;
  /**
   * Origin of the row. "sms" (default) runs the full rule-match / auto-apply
   * pipeline. "manual" inserts an already-categorized ledger row WITHOUT bumping
   * actual_amount (the manual spend's quickLogSpend/PAYMENT already did that).
   */
  source?: "sms" | "manual" | null;
  /** Initial status. For a manual spend this is "categorized". */
  status?: "pending" | "categorized" | "ignored" | "duplicate" | null;
  /** Budget item this row is allocated to (manual spends arrive pre-allocated). */
  budgetItemId?: string | null;
  /** Optional human-readable name for the transaction. */
  label?: string | null;
}

/**
 * Authoritative SMS ingestion. Called on SyncEngine flush. Idempotent: a repeat
 * with the same dedupeKey returns the existing row instead of inserting again.
 *
 * - debit + matching auto-apply rule → logs the spend and warns if near limit.
 * - debit + no rule                  → stores as pending, pushes "allocate it".
 * - credit                           → stored as informational (status ignored).
 */
export async function ingestSmsTransaction(input: IngestSmsInput) {
  const { supabase, user } = await getAuthed();
  return ingestOne(supabase, user, input);
}


/**
 * Ingest many captured SMS in ONE round trip.
 *
 * Draining a backlog used to cost one server action per message - each with its
 * own auth round trip and its own request - so a phone that had been closed for
 * a day fired dozens of sequential requests on open. The per-message work is
 * unchanged; only the transport is shared.
 *
 * Deliberately sequential inside: two SMS can hit the same budget item, and
 * `quickLogSpend` is a read-modify-write on `actual_amount`. Running them in
 * parallel here would lose a spend.
 *
 * Never throws for a single bad message - each input gets its own outcome, so
 * one failure retries alone instead of poisoning the whole batch.
 */
export async function ingestSmsTransactionsBulk(
  inputs: IngestSmsInput[],
): Promise<BulkIngestOutcome[]> {
  if (!Array.isArray(inputs) || inputs.length === 0) return [];
  if (inputs.length > MAX_BULK_INGEST) {
    throw new Error(`Too many transactions in one batch (max ${MAX_BULK_INGEST})`);
  }

  const { supabase, user } = await getAuthed();

  const outcomes: BulkIngestOutcome[] = [];
  for (const input of inputs) {
    try {
      outcomes.push({ ok: true, result: await ingestOne(supabase, user, input) });
    } catch (err) {
      outcomes.push({
        ok: false,
        error: err instanceof Error ? err.message : "Ingest failed",
      });
    }
  }
  return outcomes;
}

/**
 * The actual ingest of one message, against an already-authenticated client.
 * Shared by the single and bulk entry points above.
 */
async function ingestOne(
  supabase: Supa,
  user: { id: string },
  input: IngestSmsInput,
) {
  // 1. Idempotent dedupe - re-delivered SMS or sync retries collapse here.
  // Return the FULL row: the sync engine replaces the IDB record with whatever
  // this returns, so a partial object would wipe status/amount and the txn
  // would vanish from the pending list.
  const { data: existing } = await supabase
    .from("sms_transactions")
    .select("*")
    .eq("user_id", user.id)
    .eq("dedupe_key", input.dedupeKey)
    .maybeSingle();
  if (existing) return existing;

  // 1a. Manual spend → ledger-only row. The manual budget spend already bumped
  // actual_amount via quickLogSpend (PAYMENT), so this inserts an
  // already-categorized record WITHOUT re-applying the spend or running the
  // rule-match / notification pipeline. Returns the full row so the sync engine
  // reconciles the optimistic temp_ row with the canonical server id.
  if (input.source === "manual") {
    const merchantNormalized = input.merchantRaw
      ? normalizeMerchant(input.merchantRaw)
      : null;
    const { data: manualTxn, error: manualErr } = await supabase
      .from("sms_transactions")
      .insert({
        user_id: user.id,
        amount: input.amount,
        currency: input.currency ?? null,
        merchant_raw: input.merchantRaw ?? null,
        merchant_normalized: merchantNormalized,
        direction: input.direction ?? "debit",
        occurred_at: input.occurredAt ?? null,
        dedupe_key: input.dedupeKey,
        status: input.status ?? "categorized",
        budget_item_id: input.budgetItemId ?? null,
        label: input.label ?? null,
        source: "manual",
        original_amount: null,
      })
      .select()
      .single();
    if (manualErr) throw new Error(manualErr.message);
    return manualTxn;
  }

  // 1b. Template blocklist - the user reported this kind of SMS as wrongly
  // captured. No-op so the same template never re-appears as a transaction.
  if (input.templateKey) {
    const { data: blocked } = await supabase
      .from("sms_blocklist")
      .select("id")
      .eq("user_id", user.id)
      .eq("template_key", input.templateKey)
      .maybeSingle();
    if (blocked) return { ok: true as const, blocked: true as const };
  }

  const merchantNormalized = input.merchantRaw
    ? normalizeMerchant(input.merchantRaw)
    : null;
  // Require an EXPLICIT debit. A missing direction used to count as a spend,
  // which meant any payload without one (a stale cached client, a body the
  // parser read no cue from) logged money the user never spent.
  const isDebit = input.direction === "debit";
  const actionable = isDebit && typeof input.amount === "number" && input.amount > 0;

  // 2. Server-authoritative rule match (rules may have changed since capture).
  // Collect ALL matching rules so a stale one can't shadow a working one.
  let candidates: MerchantRule[] = [];
  if (actionable && input.merchantRaw) {
    const { data: rows } = await supabase
      .from("merchant_rules")
      .select("*")
      .eq("user_id", user.id);
    candidates = matchMerchantRules(
      input.merchantRaw,
      (rows ?? []) as MerchantRule[],
    );
  }

  // 3. Insert the transaction record. Kick off the currency read now so it
  // overlaps the insert round trip instead of blocking after it.
  const curPromise = getUserCurrency(supabase, user.id);
  const initialStatus = !isDebit ? "ignored" : "pending";
  const { data: txn, error: insErr } = await supabase
    .from("sms_transactions")
    .insert({
      user_id: user.id,
      // raw_text / sender deliberately omitted - the raw SMS never leaves the
      // device; only extracted fields + the hashed dedupe_key are stored.
      amount: input.amount,
      currency: input.currency ?? null,
      merchant_raw: input.merchantRaw ?? null,
      merchant_normalized: merchantNormalized,
      direction: input.direction ?? null,
      occurred_at: input.occurredAt ?? null,
      dedupe_key: input.dedupeKey,
      // Persist the template signature so "Not a transaction" can blocklist this
      // kind of SMS without the raw body (which never leaves the device).
      template_key: input.templateKey ?? null,
      status: initialStatus,
    })
    .select()
    .single();
  if (insErr) throw new Error(insErr.message);

  const cur = await curPromise;
  const merchantLabel = input.merchantRaw || merchantNormalized || "Unknown";

  // 4a. Auto-apply a known merchant rule - but only against THIS period's item.
  // A rule keyed to last month's template item resolves to this month's item;
  // selectRuleForPeriod skips stale/duplicate rules that no longer resolve, so a
  // broken rule can't shadow a working one. No resolution → leave pending.
  // See lib/sms/resolveRuleItem.ts.
  if (actionable && candidates.length > 0) {
    const ctx = await loadPeriodContext(supabase, user.id, input.occurredAt);
    const sel = selectRuleForPeriod(candidates, ctx);
    if (sel) {
      const { rule, itemId: resolvedItemId } = sel;
      try {
        await quickLogSpend(resolvedItemId, input.amount as number, {
          kind: "sms",
          merchant: merchantLabel,
        });
        await supabase
          .from("sms_transactions")
          .update({
            status: "categorized",
            budget_item_id: resolvedItemId,
            matched_rule_id: rule.id,
          })
          .eq("id", txn.id)
          .eq("user_id", user.id);
        await supabase
          .from("merchant_rules")
          .update({
            times_applied: (rule.times_applied ?? 0) + 1,
            // Refresh the denormalized cache to the item just charged.
            budget_item_id: resolvedItemId,
          })
          .eq("id", rule.id)
          .eq("user_id", user.id);

        await notifyIfNearLimit(supabase, user.id, resolvedItemId, cur);
        // Return the full row reflecting the final categorized state.
        return {
          ...txn,
          status: "categorized" as const,
          budget_item_id: resolvedItemId,
          matched_rule_id: rule.id,
        };
      } catch {
        // Fall through to manual categorization if the spend log failed.
      }
    }
  }

  // 4b. Unknown debit → ask the user to allocate it.
  if (actionable) {
    await notifyUser(user.id, {
      title: "🐾 A wild spend appeared!",
      body: `${fmt(input.amount as number, cur)} at ${merchantLabel}. Tap to give it a home.`,
      tag: `sms-txn-${txn.id}`,
      url: `/sms?txn=${txn.id}`,
    });
    await logActivity(supabase, user.id, {
      action_type: "sms_txn_pending",
      category: "budget",
      title: `Unallocated transaction: ${fmt(input.amount as number, cur)}`,
      description: `${fmt(input.amount as number, cur)} at ${merchantLabel} from SMS`,
      metadata: { txnId: txn.id, merchant: merchantLabel, amount: input.amount },
    });
  }

  // Full row (status "pending" for an unmatched debit, "ignored" for a credit).
  return txn;
}

export interface CategorizeSmsInput {
  txnId: string;
  budgetItemId: string;
  /** Persist a merchant rule so future SMS from this merchant auto-apply. */
  rememberRule?: boolean;
  matchType?: "exact" | "contains" | "regex";
  /** Optional human-readable name for the transaction (overrides merchant_raw in lists). */
  label?: string | null;
  /**
   * Edited spend amount. When provided and ≠ the parsed amount, the EDITED value
   * is logged against the budget item and persisted as `amount`; the original
   * parsed amount is preserved in `original_amount` (only if not already set).
   */
  amount?: number;
}

/**
 * Learn (or re-point) the rule for a merchant. Re-points an existing rule with
 * the same (match_type, pattern) rather than stacking a duplicate - so a
 * corrected allocation overwrites the old (possibly stale) target instead of
 * leaving a shadow rule behind. See resolveRuleItem.ts.
 */
async function upsertMerchantRule(
  supabase: Supa,
  userId: string,
  rule: {
    pattern: string;
    matchType: MerchantRule["match_type"];
    budgetItemId: string;
    item: {
      category_id: string;
      template_id: string | null;
      template_item_id: string | null;
    };
  },
): Promise<string | null> {
  const ruleFields = {
    merchant_normalized: rule.pattern,
    // Durable cross-month key; budget_item_id/category_id are now caches.
    template_id: rule.item.template_id,
    template_item_id: rule.item.template_item_id,
    budget_item_id: rule.budgetItemId,
    category_id: rule.item.category_id,
    auto_apply: true,
  };

  const { data: existing } = await supabase
    .from("merchant_rules")
    .select("id")
    .eq("user_id", userId)
    .eq("match_type", rule.matchType)
    .eq("pattern", rule.pattern)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("merchant_rules")
      .update(ruleFields)
      .eq("id", existing.id)
      .eq("user_id", userId);
    return existing.id;
  }
  const { data: created } = await supabase
    .from("merchant_rules")
    .insert({
      user_id: userId,
      match_type: rule.matchType,
      pattern: rule.pattern,
      ...ruleFields,
    })
    .select("id")
    .single();
  return created?.id ?? null;
}

/** Apply a user's category choice to a pending SMS txn, optionally learning a rule. */
export async function categorizeSmsTransaction(input: CategorizeSmsInput) {
  const { supabase, user } = await getAuthed();

  // The transaction, the item's durable template identity (needed for the rule +
  // near-limit math; see lib/sms/resolveRuleItem.ts), and the user's currency are
  // three independent reads - fetch them together.
  const [{ data: txn }, { data: item }, cur] = await Promise.all([
    supabase
      .from("sms_transactions")
      .select("*")
      .eq("id", input.txnId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("budget_items")
      .select("id, category_id, template_id, template_item_id")
      .eq("id", input.budgetItemId)
      .eq("user_id", user.id)
      .maybeSingle(),
    getUserCurrency(supabase, user.id),
  ]);
  if (!txn) throw new Error("Transaction not found");
  if (txn.status === "categorized") return { ok: true, already: true as const };
  if (typeof txn.amount !== "number" || txn.amount <= 0)
    throw new Error("Transaction has no spendable amount");
  if (!item) throw new Error("Budget item not found");

  // An edited amount logs the EDITED value (not the parsed one) and stashes the
  // original parsed amount the first time it changes.
  const edited = isAmountEdited(txn.amount, input.amount);
  const spendAmount = effectiveAmount(txn.amount, input.amount) as number;
  const originalAmount = nextOriginalAmount(
    txn.amount,
    txn.original_amount,
    input.amount,
  );

  await quickLogSpend(input.budgetItemId, spendAmount, {
    kind: "sms",
    merchant: txn.merchant_raw || txn.merchant_normalized || null,
  });

  let ruleId: string | null = null;
  if (input.rememberRule && txn.merchant_normalized) {
    ruleId = await upsertMerchantRule(supabase, user.id, {
      pattern: txn.merchant_normalized,
      matchType: input.matchType ?? "contains",
      budgetItemId: input.budgetItemId,
      item,
    });
  }

  await supabase
    .from("sms_transactions")
    .update({
      status: "categorized",
      budget_item_id: input.budgetItemId,
      matched_rule_id: ruleId,
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(edited ? { amount: spendAmount, original_amount: originalAmount } : {}),
    })
    .eq("id", input.txnId)
    .eq("user_id", user.id);

  await notifyIfNearLimit(supabase, user.id, input.budgetItemId, cur);

  return { ok: true, ruleCreated: Boolean(ruleId) };
}

/**
 * Every split item must exist for this user, and so must any asset/debt it is
 * linked to (the targets quickLogSpend cascades into). Throws before a split
 * writes anything, so it never half-applies on a permanent failure.
 */
async function assertSplitTargetsExist(
  supabase: Supa,
  userId: string,
  itemIds: string[],
): Promise<void> {
  const { data: items, error } = await supabase
    .from("budget_items")
    .select("id, link_type, link_id")
    .in("id", itemIds)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  const rows = (items ?? []) as Array<{
    id: string;
    link_type: string | null;
    link_id: string | null;
  }>;
  const found = new Set(rows.map((r) => r.id));
  if (itemIds.some((id) => !found.has(id))) throw new Error("Split item not found");

  const linked = (kind: string) => [
    ...new Set(
      rows.filter((r) => r.link_type === kind && r.link_id).map((r) => r.link_id as string),
    ),
  ];
  for (const [kind, table] of [
    ["asset", "assets"],
    ["debt", "debts"],
  ] as const) {
    const ids = linked(kind);
    if (ids.length === 0) continue;
    const { data: targets, error: tErr } = await supabase
      .from(table)
      .select("id")
      .in("id", ids)
      .eq("user_id", userId);
    if (tErr) throw new Error(tErr.message);
    const have = new Set((targets ?? []).map((t) => (t as { id: string }).id));
    if (ids.some((id) => !have.has(id))) {
      throw new Error(kind === "asset" ? "Linked asset missing" : "Linked debt missing");
    }
  }
}

/**
 * Split one pending transaction (SMS) or a manual spend across 2+ budget items.
 * SMS part 1 reuses the source row; every other part is a new categorized row
 * keyed by a deterministic dedupe key, so a retry skips what already landed.
 * Never creates or touches a merchant rule.
 */
export async function splitTransaction(
  input: SplitTxnPayload,
): Promise<SplitResult> {
  const { supabase, user } = await getAuthed();
  const isSms = input.sourceTxnId != null;

  const amounts = input.parts.map((p) => roundMoney(p.amount));
  const itemKeys = input.parts.map((p) => p.budgetItemId);
  if (
    input.parts.length < 2 ||
    amounts.some((a) => !(a > 0)) ||
    new Set(itemKeys).size !== itemKeys.length ||
    roundMoney(amounts.reduce((s, a) => s + a, 0)) !== roundMoney(input.total)
  ) {
    throw new Error("Invalid split");
  }

  let sourcePending = false;
  if (isSms) {
    const { data: src } = await supabase
      .from("sms_transactions")
      .select("id, status")
      .eq("id", input.sourceTxnId as string)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!src) throw new Error("Transaction is no longer pending");
    if (src.status === "pending") {
      sourcePending = true;
    } else {
      // Already categorized: only valid if THIS split already ran (part 2 exists).
      const second = input.parts[1];
      const { data: done } = second
        ? await supabase
            .from("sms_transactions")
            .select("id")
            .eq("user_id", user.id)
            .eq("dedupe_key", second.dedupeKey)
            .maybeSingle()
        : { data: null };
      if (!done) throw new Error("Transaction is no longer pending");
    }
  }

  // Pre-check every part's item and linked asset/debt BEFORE any write.
  // quickLogSpend throws a real (non-transient) error for a missing item or
  // link target; hitting that on part 3 after part 2 applied would exhaust the
  // retries, roll the source back to pending at full amount and leave part 2
  // counted on the server - a later re-allocation would double-count it.
  await assertSplitTargetsExist(supabase, user.id, itemKeys);

  const merchant = input.merchantRaw || input.merchantNormalized || null;
  const partIdMap: SplitResult["partIdMap"] = [];

  // SMS: parts 2..n first, the source row (part 1) LAST, so "source categorized"
  // means every other part already landed and a crashed request is retryable.
  const order = input.parts.map((_, i) => i);
  if (isSms) order.push(order.shift() as number);
  let applied = 0;

  for (const i of order) {
    const part = input.parts[i];
    const amount = amounts[i];

    if (isSms && i === 0) {
      if (!sourcePending) continue;
      await quickLogSpend(part.budgetItemId, amount, { kind: "sms", merchant });
      const { error: updErr } = await supabase
        .from("sms_transactions")
        .update({
          status: "categorized",
          budget_item_id: part.budgetItemId,
          amount,
          label: input.label,
          matched_rule_id: null,
        })
        .eq("id", input.sourceTxnId as string)
        .eq("user_id", user.id);
      if (updErr) throw new Error(updErr.message);
      applied++;
      continue;
    }

    const { data: existing } = await supabase
      .from("sms_transactions")
      .select("*")
      .eq("user_id", user.id)
      .eq("dedupe_key", part.dedupeKey)
      .maybeSingle();
    let row = existing as Record<string, unknown> | null;
    if (!row) {
      if (isSms) {
        await quickLogSpend(part.budgetItemId, amount, { kind: "sms", merchant });
      } else {
        await quickLogSpend(part.budgetItemId, amount);
      }
      const { data: inserted, error } = await supabase
        .from("sms_transactions")
        .insert({
          user_id: user.id,
          amount,
          currency: input.currency,
          merchant_raw: input.merchantRaw,
          merchant_normalized: input.merchantNormalized,
          direction: "debit",
          occurred_at: input.occurredAt,
          dedupe_key: part.dedupeKey,
          status: "categorized",
          budget_item_id: part.budgetItemId,
          label: input.label,
          source: isSms ? "sms" : "manual",
          matched_rule_id: null,
          original_amount: null,
          raw_text: null,
          sender: null,
          template_key: null,
        })
        .select()
        .single();
      if (error || !inserted) throw new Error(error?.message ?? "Split insert failed");
      row = inserted as Record<string, unknown>;
      applied++;
    }
    if (part.tempId) {
      partIdMap.push({ tempId: part.tempId, realId: row.id as string, record: row });
    }
  }

  // Full retry: nothing new landed, so the first run already notified + logged.
  if (applied === 0) return { ok: true, partIdMap };

  const cur = await getUserCurrency(supabase, user.id);
  const itemIds = [...new Set(input.parts.map((p) => p.budgetItemId))];
  for (const id of itemIds) await notifyIfNearLimit(supabase, user.id, id, cur);

  const { data: items } = await supabase
    .from("budget_items")
    .select("id, name")
    .eq("user_id", user.id)
    .in("id", itemIds);
  const names = new Map((items ?? []).map((r) => [r.id as string, r.name as string]));
  await logActivity(supabase, user.id, {
    action_type: isSms ? "sms_txn_split" : "manual_spend_split",
    category: "budget",
    title: `Split ${merchant || input.label || "transaction"} ${fmt(input.total, cur)}`,
    description: input.parts
      .map((p) => `${names.get(p.budgetItemId) ?? "Item"} ${fmt(roundMoney(p.amount), cur)}`)
      .join(", "),
  });

  return { ok: true, partIdMap };
}

export interface RecategorizeSmsInput {
  txnId: string;
  newBudgetItemId: string;
  label?: string | null;
  /**
   * Learn / re-point the merchant's rule to `newBudgetItemId` (the Edit sheet's
   * remember checkbox). Forgetting goes through deleteMerchantRule instead.
   */
  rememberRule?: boolean;
  /**
   * Edited spend amount. When provided and ≠ the current amount, the budget
   * item totals are reconciled against the new value and `amount` /
   * `original_amount` are persisted.
   */
  amount?: number;
}

/**
 * Refund (if categorized) then delete an sms_transactions row. Shared by
 * deleteSmsTransaction and reportSmsMistake. Returns the deleted row (or null if
 * it didn't exist) so callers can log/derive labels from it. No-op if missing.
 */
async function refundAndDeleteTxn(
  supabase: Supa,
  userId: string,
  txnId: string,
): Promise<Record<string, unknown> | null> {
  const { data: txn } = await supabase
    .from("sms_transactions")
    .select("*")
    .eq("id", txnId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!txn) return null;

  if (txn.status === "categorized" && txn.budget_item_id && typeof txn.amount === "number" && txn.amount > 0) {
    try {
      await reverseSpend(txn.budget_item_id, txn.amount, {
        kind: "sms",
        merchant: txn.merchant_raw || txn.merchant_normalized || null,
      });
    } catch {
      // Budget item gone or cascade failed - still remove the txn row.
    }
  }

  const { error } = await supabase
    .from("sms_transactions")
    .delete()
    .eq("id", txnId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  return txn as Record<string, unknown>;
}

/** Delete an SMS txn. If categorized, refund its amount to the budget item first. */
export async function deleteSmsTransaction(txnId: string) {
  const { supabase, user } = await getAuthed();

  const txn = await refundAndDeleteTxn(supabase, user.id, txnId);
  if (!txn) return { ok: true as const };

  const cur = await getUserCurrency(supabase, user.id);
  const amount = txn.amount as number | null;
  const merchant =
    (txn.label as string | null) ||
    (txn.merchant_raw as string | null) ||
    (txn.merchant_normalized as string | null) ||
    "Unknown";
  await logActivity(supabase, user.id, {
    action_type: "sms_txn_deleted",
    category: "budget",
    title: `Deleted SMS transaction${typeof amount === "number" ? ` ${fmt(amount, cur)}` : ""}`,
    description: `Removed transaction at ${merchant}`,
    metadata: { txnId, merchant, amount, wasCategorized: txn.status === "categorized" },
  });

  return { ok: true as const };
}

export interface ReportSmsMistakeInput {
  txnId: string;
  /** One-way hash of the SMS template to block (sender + masked skeleton). */
  templateKey: string;
  /** Optional human-readable sample (e.g. merchant) for the blocklist UI. */
  sampleLabel?: string | null;
}

/**
 * "Report wrong SMS": record the SMS *template* in the user's blocklist (so
 * future SMS of the same kind are skipped at ingest), then refund + delete the
 * wrongly-captured transaction. Idempotent on the unique(user_id, template_key)
 * constraint - re-reporting the same template silently no-ops the upsert.
 */
export async function reportSmsMistake(input: ReportSmsMistakeInput) {
  const { supabase, user } = await getAuthed();

  // Blocklist the template (idempotent - ignore the unique-constraint conflict).
  const { error: blockErr } = await supabase
    .from("sms_blocklist")
    .upsert(
      {
        user_id: user.id,
        template_key: input.templateKey,
        sample_label: input.sampleLabel ?? null,
      },
      { onConflict: "user_id,template_key", ignoreDuplicates: true },
    );
  if (blockErr) throw new Error(blockErr.message);

  // Read back the canonical blocklist row so the sync engine can reconcile the
  // optimistic temp_ row to its real id (the INSERT enqueue carries a tempId).
  // Without a returned `id`, the temp row would never map → it'd linger in IDB
  // and duplicate the hydrated real row in the Blocked list.
  const { data: blockRow } = await supabase
    .from("sms_blocklist")
    .select("*")
    .eq("user_id", user.id)
    .eq("template_key", input.templateKey)
    .maybeSingle();

  // Refund (if categorized) + delete the offending transaction.
  const txn = await refundAndDeleteTxn(supabase, user.id, input.txnId);

  const cur = await getUserCurrency(supabase, user.id);
  const amount = (txn?.amount as number | null) ?? null;
  const merchant =
    (txn?.label as string | null) ||
    (txn?.merchant_raw as string | null) ||
    (txn?.merchant_normalized as string | null) ||
    input.sampleLabel ||
    "Unknown";
  await logActivity(supabase, user.id, {
    action_type: "sms_txn_reported",
    category: "budget",
    title: `Reported wrong SMS${typeof amount === "number" ? ` ${fmt(amount, cur)}` : ""}`,
    description: `Blocked this kind of SMS and removed it (at ${merchant})`,
    metadata: {
      txnId: input.txnId,
      templateKey: input.templateKey,
      merchant,
      amount,
    },
  });

  // Return the blocklist row (with its real id) so SyncEngine reconciles the
  // optimistic temp_ row. Fall back to a bare ok if the read-back somehow missed.
  return blockRow ?? { ok: true as const };
}

/** The user's SMS blocklist rows (reported "not a transaction" templates). */
export async function getBlocklist() {
  const { supabase, user } = await getAuthed();
  const { data, error } = await supabase
    .from("sms_blocklist")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Unblock: remove a blocklist row so future SMS of that template are tracked
 * again. Idempotent - deleting a missing row is a no-op. Does NOT restore any
 * already-removed transactions.
 */
export async function deleteBlocklistEntry(id: string) {
  const { supabase, user } = await getAuthed();
  const { error } = await supabase
    .from("sms_blocklist")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) throw new Error(error.message);
  return { ok: true as const };
}

/**
 * Forget a remembered merchant: delete its rule so future SMS from it land in
 * Pending again. Keyed by (match_type, pattern) - the identity the categorize
 * upsert uses - not by id, because the device only ever holds the optimistic
 * temp_ id for a rule it learned. Idempotent. Already-allocated transactions
 * stay where they are.
 */
export async function deleteMerchantRule(input: {
  pattern: string;
  matchType: MerchantRule["match_type"];
}) {
  const { supabase, user } = await getAuthed();
  const { error } = await supabase
    .from("merchant_rules")
    .delete()
    .eq("user_id", user.id)
    .eq("match_type", input.matchType)
    .eq("pattern", input.pattern);
  if (error) throw new Error(error.message);
  return { ok: true as const };
}

/** Reverse a categorized txn's spend and move it back to pending. */
export async function unallocateSmsTransaction(txnId: string) {
  const { supabase, user } = await getAuthed();

  const { data: txn } = await supabase
    .from("sms_transactions")
    .select("*")
    .eq("id", txnId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!txn) throw new Error("Transaction not found");
  if (txn.status !== "categorized") return { ok: true as const, already: true as const };

  if (txn.budget_item_id && typeof txn.amount === "number" && txn.amount > 0) {
    await reverseSpend(txn.budget_item_id, txn.amount, {
      kind: "sms",
      merchant: txn.merchant_raw || txn.merchant_normalized || null,
    });
  }

  const { error } = await supabase
    .from("sms_transactions")
    .update({ status: "pending", budget_item_id: null, matched_rule_id: null })
    .eq("id", txnId)
    .eq("user_id", user.id);
  if (error) throw new Error(error.message);

  await logActivity(supabase, user.id, {
    action_type: "sms_txn_unallocated",
    category: "budget",
    title: `Unallocated SMS transaction`,
    description: `Transaction returned to pending`,
    metadata: { txnId, amount: txn.amount },
  });

  return { ok: true as const };
}

/** Move a categorized txn to a different budget item (reverse old, apply new). */
export async function recategorizeSmsTransaction(input: RecategorizeSmsInput) {
  const { supabase, user } = await getAuthed();

  const { data: txn } = await supabase
    .from("sms_transactions")
    .select("*")
    .eq("id", input.txnId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!txn) throw new Error("Transaction not found");
  if (txn.status !== "categorized" || !txn.budget_item_id)
    throw new Error("Transaction is not allocated");

  const sameItem = input.newBudgetItemId === txn.budget_item_id;
  const oldAmount = typeof txn.amount === "number" ? txn.amount : 0;
  const edited = isAmountEdited(oldAmount, input.amount);
  const newAmount = effectiveAmount(oldAmount, input.amount) as number;
  const originalAmount = nextOriginalAmount(
    oldAmount,
    txn.original_amount,
    input.amount,
  );
  const merchant = txn.merchant_raw || txn.merchant_normalized || null;

  if (!sameItem && oldAmount > 0) {
    // Moving: reverse the OLD amount off the old item, apply the (possibly
    // edited) NEW amount to the new item. Reverse first to avoid a transient
    // double-count.
    await reverseSpend(txn.budget_item_id, oldAmount, { kind: "sms", merchant });
    if (newAmount > 0)
      await quickLogSpend(input.newBudgetItemId, newAmount, { kind: "sms", merchant });
  } else if (sameItem && edited) {
    // Same item, amount changed: apply only the delta (new - old).
    const delta = newAmount - oldAmount;
    if (delta > 0)
      await quickLogSpend(txn.budget_item_id, delta, { kind: "sms", merchant });
    else if (delta < 0)
      await reverseSpend(txn.budget_item_id, -delta, { kind: "sms", merchant });
  }

  const { error } = await supabase
    .from("sms_transactions")
    .update({
      budget_item_id: input.newBudgetItemId,
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(edited ? { amount: newAmount, original_amount: originalAmount } : {}),
    })
    .eq("id", input.txnId)
    .eq("user_id", user.id);
  if (error) throw new Error(error.message);

  if (input.rememberRule && txn.merchant_normalized) {
    const { data: item } = await supabase
      .from("budget_items")
      .select("category_id, template_id, template_item_id")
      .eq("id", input.newBudgetItemId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (item) {
      await upsertMerchantRule(supabase, user.id, {
        pattern: txn.merchant_normalized,
        matchType: "contains",
        budgetItemId: input.newBudgetItemId,
        item,
      });
    }
  }

  const cur = await getUserCurrency(supabase, user.id);
  await logActivity(supabase, user.id, {
    action_type: "sms_txn_recategorized",
    category: "budget",
    title: sameItem ? `Renamed SMS transaction` : `Re-allocated SMS transaction`,
    description: sameItem
      ? `Transaction renamed`
      : `Moved ${typeof txn.amount === "number" ? fmt(txn.amount, cur) : "transaction"} to another budget item`,
    metadata: { txnId: input.txnId, newBudgetItemId: input.newBudgetItemId, amount: txn.amount },
  });

  return { ok: true as const };
}

/** Dismiss a pending SMS txn without logging a spend. */
export async function ignoreSmsTransaction(txnId: string) {
  const { supabase, user } = await getAuthed();
  const { error } = await supabase
    .from("sms_transactions")
    .update({ status: "ignored" })
    .eq("id", txnId)
    .eq("user_id", user.id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Warn (web push) when the budget item - or its category - crosses 90%/100%. */
async function notifyIfNearLimit(
  supabase: Supa,
  userId: string,
  budgetItemId: string,
  currency: string,
): Promise<void> {
  const { data: item } = await supabase
    .from("budget_items")
    .select("name, planned_amount, actual_amount, category_id")
    .eq("id", budgetItemId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!item) return;

  // Item-level: actual vs planned (what the spend was allocated against).
  const planned = Number(item.planned_amount);
  const actual = Number(item.actual_amount);
  // Item OVERSPEND web-push is owned by quickLogSpend (escalating, per-overspend).
  // Always preceded by a quickLogSpend call in this module - skip here to avoid a duplicate.
  // Use STRICT `>` to match quickLogSpend's ownership (isOver = newActual > planned):
  // at exactly actual === planned quickLogSpend does NOT fire, so we must fall through
  // to the near-limit branch below rather than skip and drop the push.
  if (planned > 0 && actual > planned) return;
  if (planned > 0 && actual / planned >= NEAR_LIMIT_RATIO) {
    await sendNearLimitPush(userId, item.name, actual, planned, currency);
    return;
  }

  // Category-level fallback: total spent vs allocated.
  const { data: category } = await supabase
    .from("categories")
    .select("id, name, allocated_amount")
    .eq("id", item.category_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!category) return;
  const allocated = Number(category.allocated_amount);
  if (!(allocated > 0)) return;

  const { data: items } = await supabase
    .from("budget_items")
    .select("actual_amount")
    .eq("category_id", category.id)
    .eq("user_id", userId);
  const spent = (items ?? []).reduce((s, r) => s + Number(r.actual_amount), 0);
  if (spent / allocated < NEAR_LIMIT_RATIO) return;
  await sendNearLimitPush(userId, category.name, spent, allocated, currency);
}

async function sendNearLimitPush(
  userId: string,
  name: string,
  used: number,
  total: number,
  currency: string,
): Promise<void> {
  const over = used >= total;
  const remaining = Math.max(0, total - used);
  await notifyUser(userId, {
    title: over ? "🙀 Budget blown!" : "😼 Budget's getting thin",
    body: over
      ? `${name} is over by ${fmt(used - total, currency)}. The cat's out of the bag.`
      : `${name} at ${Math.round((used / total) * 100)}% - only ${fmt(remaining, currency)} left. Tread softly.`,
    tag: `budget-warn-${name}`,
    url: "/budget",
  });
}

// Note: SMS parsing is 100% on-device (lib/ai/parseSmsTransaction.ts). The former
// OpenRouter LLM fallback was removed so no SMS content is ever sent to a third
// party - required for the Play "SMS-based money management" data-use policy.

/**
 * Bill log duplicate check: the signed-in user's ledger rows between two ISO
 * timestamps. IDB keeps only the newest rows on a fresh device, so a statement
 * for last month is checked against the server too.
 */
export async function getLedgerRange(fromISO: string, toISO: string): Promise<LedgerRow[]> {
  const user = await getAuthedUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sms_transactions")
    .select("id, amount, occurred_at, status, dedupe_key, original_amount, budget_item_id")
    .eq("user_id", user.id)
    .eq("direction", "debit")
    .gte("occurred_at", fromISO)
    .lte("occurred_at", toISO)
    .limit(2000);
  if (error || !data) return [];
  return data
    .filter((r) => typeof r.amount === "number" && r.occurred_at)
    .map((r) => ({
      id: r.id,
      amount: Number(r.amount),
      occurredAt: r.occurred_at as string,
      status: r.status as LedgerRow["status"],
      dedupeKey: r.dedupe_key,
      originalAmount: r.original_amount == null ? null : Number(r.original_amount),
      budgetItemId: r.budget_item_id,
    }));
}
