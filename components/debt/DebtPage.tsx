"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { Empty, Meter, Segmented } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { HeroFigure } from "@/components/wealth/parts";
import { useWealthAdd } from "@/components/wealth/WealthAdd";
import { DebtFormSheet } from "./DebtFormSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useAddDebt } from "@/lib/hooks/useDebt";
import { resolveColor } from "@/lib/theme/dataViz";
import { isLendOverdue, isLendSettled, lendLeft } from "@/lib/wealth/wealth";

export type Debt = {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  type: "internal" | "external" | "lent";
  principal: number;
  interestRate: number;
  monthlyMin: number;
  totalPaid: number;
  expectedPayoffDate?: string | null;
  isClosed: boolean;
  interestType: "flat" | "diminishing";
  loanTenureMonths: number | null;
  totalRepayable: number;
};

/** Leading tile for a debt/lend row: its emoji, or a generic glyph. */
export function DebtGlyph({ icon }: { icon?: string | null }) {
  return icon ? <span className="wealth-emoji">{icon}</span> : <Icon name="solar:card-bold" />;
}

/** "Friends owe you" card pinned on Wealth → Debt (allocat-design lent-card.js). */
function LentCard({ lents }: { lents: Debt[] }) {
  const fmt = useFormatCurrency();
  const active = lents.filter((l) => !isLendSettled(l));
  const left = active.reduce((s, l) => s + lendLeft(l), 0);
  const today = new Date();
  const overdue = active.filter((l) => isLendOverdue(l, today));
  const people = `${active.length} ${active.length === 1 ? "person" : "people"}`;
  const note =
    active.length === 0
      ? "Lent money to someone? Track it here."
      : overdue.length === 0
        ? people
        : `${people} · ${overdue.length === 1 ? `${overdue[0].name} is` : `${overdue.length} are`} overdue`;
  return (
    <div className="lent-card-section">
      <Link className="card lent-card" href="/wealth/lent">
        <span className="row-icon tone-teal">
          <Icon name="solar:hand-money-bold" />
        </span>
        <span className="row-body">
          <span className="lent-card-title">Friends owe you</span>
          <span className="lent-card-note">{note}</span>
        </span>
        <span className="lent-card-amount">{fmt(left)}</span>
        <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
      </Link>
    </div>
  );
}

/** Wealth → Debt panel (allocat-design insights.html #debt-panel). */
export default function DebtPage({ data }: { data: Debt[] }) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const addDebt = useAddDebt();
  const [tab, setTab] = useState<"active" | "closed">("active");
  const [addOpen, setAddOpen] = useState(false);

  const openAdd = () => {
    haptic.light();
    setAddOpen(true);
  };
  useWealthAdd("Add debt", openAdd);

  const debts = data.filter((d) => d.type !== "lent");
  const lents = data.filter((d) => d.type === "lent");
  const active = debts.filter((d) => !d.isClosed);
  const closed = debts.filter((d) => d.isClosed);

  const outstanding = active.reduce((s, d) => s + Math.max(0, d.principal - d.totalPaid), 0);
  const totalPrincipal = active.reduce((s, d) => s + d.principal, 0);
  const totalPaid = active.reduce((s, d) => s + d.totalPaid, 0);
  const paidShare = totalPrincipal > 0 ? totalPaid / totalPrincipal : 0;

  const sheet = (
    <DebtFormSheet
      mode="add"
      open={addOpen}
      onClose={() => setAddOpen(false)}
      onSave={(f) =>
        addDebt.mutate({ name: f.name, type: "external", principal: f.principal, interestRate: 0, monthlyMin: 0 })
      }
    />
  );

  if (debts.length === 0) {
    return (
      <>
        <Empty
          icon="solar:card-bold"
          title="No debts yet"
          text="Track loans you owe (a credit card, an EMI, a friend) and watch the balance shrink as you pay it down."
          action={{ label: "Add a debt", onClick: openAdd }}
        />
        <LentCard lents={lents} />
        {sheet}
      </>
    );
  }

  const list = tab === "active" ? active : closed;

  return (
    <>
      <div className="card card--hero paw-watermark" role="group" aria-label="Total outstanding" id="debt-hero-section">
        <div className="card-head">
          <span className="card-label">Total outstanding</span>
          {totalPrincipal > 0 && (
            <span className="chip chip--positive">{paidShare >= 1 ? "Cleared" : "Paying down"}</span>
          )}
        </div>
        <HeroFigure text={fmt(outstanding)} />
        <div id="debt-progress-ruler">
          <Meter value={paidShare} large label="All debts paid off" />
        </div>
        <p className="card-foot">
          {active.length} active {active.length === 1 ? "debt" : "debts"}
          {totalPrincipal > 0 ? ` · left of ${fmt(totalPrincipal)} total` : ""}
        </p>
      </div>

      <LentCard lents={lents} />

      <section className="section">
        <div className="wealth-seg" id="debt-tabs">
          <Segmented
            label="Debts shown"
            value={tab}
            onChange={setTab}
            options={[
              { value: "active", label: <>Active<span>{active.length}</span></> },
              { value: "closed", label: <>Closed<span>{closed.length}</span></> },
            ]}
          />
        </div>
        <ul className="list segmented-panel" key={tab}>
          {list.length === 0 ? (
            <li className="wealth-empty-row">{tab === "active" ? "No active debts." : "No closed debts yet."}</li>
          ) : tab === "active" ? (
            list.map((d, i) => {
              const paid = Math.min(d.totalPaid, d.principal);
              const left = Math.max(0, d.principal - d.totalPaid);
              const share = d.principal > 0 ? paid / d.principal : 0;
              const color = resolveColor(d);
              return (
                <li key={d.id} style={{ "--brand": color, "--row-color": color } as CSSProperties}>
                  <Link className="row row--progress" href={`/wealth/debt/${d.id}`} id={i === 0 ? "debt-row-0" : undefined}>
                    <span className="row-icon row-icon--tint">
                      <DebtGlyph icon={d.icon} />
                    </span>
                    <span className="row-body">
                      <span className="row-line">
                        <span className="row-title">{d.name}</span>
                        <span className="row-amount">
                          {fmt(paid)}
                          <span className="row-amount-unit"> paid</span>
                        </span>
                      </span>
                      <span
                        className="meter"
                        role="meter"
                        aria-label={`${d.name} paid off`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(share * 100)}
                      >
                        <span style={{ width: `${share * 100}%` }} />
                      </span>
                      <span className="row-subtitle">
                        {fmt(left)} left of {fmt(d.principal)}
                      </span>
                    </span>
                    <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                  </Link>
                </li>
              );
            })
          ) : (
            list.map((d) => (
              <li key={d.id}>
                <Link className="row" href={`/wealth/debt/${d.id}`}>
                  <span className="row-icon row-icon--tint row-icon--done">
                    <Icon name="solar:check-circle-bold" />
                  </span>
                  <span className="row-body">
                    <span className="row-title">{d.name}</span>
                  </span>
                  <span className="row-value">Paid off {fmt(d.principal)}</span>
                  <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                </Link>
              </li>
            ))
          )}
        </ul>
      </section>

      {sheet}
    </>
  );
}
