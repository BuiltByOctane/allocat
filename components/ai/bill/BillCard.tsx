"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Callout } from "@/components/kit";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import type { BillCard as Card, BillGroup } from "@/lib/ai/bill/group";
import type { NotLoggedReason, ResolvedLine } from "@/lib/ai/bill/resolve";
import type { GroupState } from "./billRows";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const REASON: Record<NotLoggedReason, string> = {
  card_bill: "Card bill payment",
  self_transfer: "Own account transfer",
  reversed: "Reversed",
  no_savings_item: "No matching savings item",
  no_loan_item: "No matching loan item",
};

function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

function LineList({ lines, fmt, reason }: { lines: ResolvedLine[]; fmt(n: number): string; reason?: boolean }) {
  return (
    <ul className="bill-lines">
      {lines.map((l) => (
        <li key={l.key}>
          <span className="bill-line-date">{shortDate(l.date)}</span>
          <span className="bill-line-text">
            {l.description}
            {reason && l.notLogged ? <span className="bill-line-reason">{REASON[l.notLogged]}</span> : null}
          </span>
          <span className="bill-line-amount">{fmt(l.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function GroupRow({
  group,
  docType,
  state,
  categories,
  categoryId,
  fmt,
  onPickCategory,
  onAllocate,
  onUndo,
}: {
  group: BillGroup;
  docType: Card["docType"];
  state: GroupState;
  categories: { id: string; name: string }[];
  categoryId: string | null;
  fmt(n: number): string;
  onPickCategory(id: string): void;
  onAllocate(): void;
  onUndo(): void;
}) {
  const [open, setOpen] = useState(false);
  const allocated = state.state === "allocated";
  const pending = state.state === "pending";
  const isNew = !group.itemId;
  const many = docType === "statement" && group.lines.length > 1;
  const chosen = categories.find((c) => c.id === categoryId);
  const glyph = categoryIcon(null, chosen?.name ?? group.category);

  return (
    <li className={`voice-row bill-row${allocated ? " is-allocated" : ""}`}>
      <div className="row">
        <span className="row-icon row-icon--tint">
          <Icon name={glyph} />
        </span>
        <button
          type="button"
          className="row-body bill-row-body"
          aria-expanded={docType === "statement" ? open : undefined}
          disabled={docType !== "statement"}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="row-title row-title--strong">{group.name}</span>
          <span className="row-subtitle">
            {allocated ? (
              <>
                <Icon name="solar:check-circle-bold" />
                Allocated to {group.name}
              </>
            ) : (
              `${many ? `${group.lines.length} payments · ` : ""}${fmt(group.total)}${isNew ? " · New item" : ""}`
            )}
          </span>
        </button>
        {allocated ? (
          <button type="button" className="btn btn--sm btn--gray" onClick={onUndo}>
            <Icon name="solar:undo-left-linear" />
            Undo
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--sm btn--tinted"
            disabled={pending || (isNew && !categoryId)}
            onClick={onAllocate}
          >
            {isNew ? (
              <>
                <Icon name="solar:add-circle-bold" />
                Create
              </>
            ) : (
              "Allocate"
            )}
          </button>
        )}
      </div>
      {isNew && !allocated && categories.length > 0 ? (
        <div className="type-selector" role="group" aria-label={`Category for ${group.name}`}>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className="type-option"
              aria-pressed={c.id === categoryId}
              disabled={pending}
              onClick={() => onPickCategory(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      ) : null}
      {open ? <LineList lines={group.lines} fmt={fmt} /> : null}
    </li>
  );
}

/**
 * Bill log: one document's review card. Rows are grouped by budget item (and
 * by cycle when a statement spans more than one); already-logged, not-logged
 * and no-budget lines are listed apart and cannot be allocated.
 */
export function BillCard({
  cardId,
  card,
  fmt,
  stateOf,
  categoryFor,
  onPickCategory,
  onAllocate,
  onAllocateAll,
  onUndo,
}: {
  cardId: string;
  card: Card;
  fmt(n: number): string;
  stateOf(key: string): GroupState;
  categoryFor(key: string, group: BillGroup): string | null;
  onPickCategory(key: string, categoryId: string): void;
  onAllocate(group: BillGroup): void;
  onAllocateAll(): void;
  onUndo(key: string): void;
}) {
  const [showLogged, setShowLogged] = useState(false);
  const [showNotLogged, setShowNotLogged] = useState(false);
  const isStatement = card.docType === "statement";
  const cycles = [...new Set(card.groups.map((g) => `${g.cycleYear}-${g.cycleMonth}`))];
  const multiCycle = cycles.length > 1;
  const loggedTotal = card.logged.reduce((s, l) => s + l.amount, 0);
  const idleCount = card.groups.filter((g) => stateOf(`${cardId}:${g.key}`).state === "idle").length;

  const range =
    card.dateFrom && card.dateTo
      ? card.dateFrom === card.dateTo
        ? shortDate(card.dateFrom)
        : `${shortDate(card.dateFrom)} to ${shortDate(card.dateTo)}`
      : null;
  const title = isStatement ? (card.merchant ? `${card.merchant} statement` : "Bank statement") : (card.merchant ?? "Bill");

  return (
    <div className="card bill-card">
      <div className="bill-card-head">
        <span className="bill-card-title">{title}</span>
        {range ? <span className="bill-card-meta">{range}</span> : null}
      </div>

      {card.billAlreadyLogged ? (
        <Callout tone="warning" icon="solar:info-circle-bold">
          This looks already logged: {fmt(card.billAlreadyLogged.amount)} on {shortDate(card.billAlreadyLogged.date)}.
        </Callout>
      ) : null}

      {cycles.map((cycle) => {
        const groups = card.groups.filter((g) => `${g.cycleYear}-${g.cycleMonth}` === cycle);
        return (
          <div key={cycle} className="bill-cycle">
            {multiCycle ? <p className="bill-cycle-caption">{MONTHS[groups[0].cycleMonth - 1]} budget</p> : null}
            <ul className="list voice-item-list bill-item-list">
              {groups.map((g) => {
                const key = `${cardId}:${g.key}`;
                return (
                  <GroupRow
                    key={g.key}
                    group={g}
                    docType={card.docType}
                    state={stateOf(key)}
                    categories={g.lines[0]?.cycle?.categories ?? []}
                    categoryId={categoryFor(key, g)}
                    fmt={fmt}
                    onPickCategory={(id) => onPickCategory(key, id)}
                    onAllocate={() => onAllocate(g)}
                    onUndo={() => onUndo(key)}
                  />
                );
              })}
            </ul>
          </div>
        );
      })}

      {card.noBudget.map((nb) => (
        <div key={`${nb.year}-${nb.month}`} className="bill-aside">
          <p className="bill-aside-title">No budget for {MONTHS[nb.month - 1]}</p>
          <p className="bill-aside-text">Make a plan for that month in Budget to log these.</p>
          <LineList lines={nb.lines} fmt={fmt} />
        </div>
      ))}

      {card.logged.length > 0 ? (
        <div className="bill-aside">
          <button type="button" className="bill-aside-toggle" aria-expanded={showLogged} onClick={() => setShowLogged((v) => !v)}>
            Already logged: {card.logged.length} {card.logged.length === 1 ? "debit" : "debits"}, {fmt(loggedTotal)}
            <Icon name={showLogged ? "solar:alt-arrow-up-linear" : "solar:alt-arrow-down-linear"} />
          </button>
          {showLogged ? <LineList lines={card.logged} fmt={fmt} /> : null}
        </div>
      ) : null}

      {card.notLogged.length > 0 ? (
        <div className="bill-aside">
          <button
            type="button"
            className="bill-aside-toggle"
            aria-expanded={showNotLogged}
            onClick={() => setShowNotLogged((v) => !v)}
          >
            Not logged: {card.notLogged.length}
            <Icon name={showNotLogged ? "solar:alt-arrow-up-linear" : "solar:alt-arrow-down-linear"} />
          </button>
          {showNotLogged ? <LineList lines={card.notLogged} fmt={fmt} reason /> : null}
        </div>
      ) : null}

      {isStatement && card.groups.length > 1 && idleCount > 0 ? (
        <button type="button" className="btn btn--tinted bill-allocate-all" onClick={onAllocateAll}>
          Allocate all
        </button>
      ) : null}

      {card.groups.length === 0 && card.noBudget.length === 0 ? (
        <p className="bill-aside-text">Nothing new to log here.</p>
      ) : null}
    </div>
  );
}
