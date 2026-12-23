"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { Empty, IconBtn, Meter, NavBar, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { DetailSkeleton, HeroFigure, useWealthDates } from "@/components/wealth/parts";
import { LentFormSheet } from "./LentFormSheet";
import type { Debt } from "./DebtPage";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useAddDebt, useDebtData } from "@/lib/hooks/useDebt";
import { resolveColor } from "@/lib/theme/dataViz";
import {
  isLendOverdue,
  isLendSettled,
  lendDueLabel,
  lendInitials,
  lendLeft,
  sortLendsByDue,
} from "@/lib/wealth/wealth";

const BACK = "/wealth?tab=debt";

/** Money lent to friends (allocat-design lent.html). Not part of net worth. */
export default function LentPage() {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const dates = useWealthDates();
  const { data, isLoading } = useDebtData();
  const addDebt = useAddDebt();
  const [addOpen, setAddOpen] = useState(false);

  if (isLoading) return <DetailSkeleton backHref={BACK} />;

  const lents = ((data ?? []) as Debt[]).filter((d) => d.type === "lent");
  const active = sortLendsByDue(lents.filter((l) => !isLendSettled(l)));
  const settled = lents.filter((l) => isLendSettled(l));
  const lent = active.reduce((s, l) => s + l.principal, 0);
  const left = active.reduce((s, l) => s + lendLeft(l), 0);
  const returned = lent - left;
  const today = new Date();

  const openAdd = () => {
    haptic.light();
    setAddOpen(true);
  };

  return (
    <Page className="wealth-detail lent">
      <NavBar backHref={BACK} action={<IconBtn icon="solar:add-linear" label="Add money lent" onClick={openAdd} />} />

      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title">Lent</h1>
        </div>
      </div>

      <section className="section">
        <div className="card card--hero lent-hero" role="group" aria-label="Friends owe you">
          <p className="card-label">Friends owe you</p>
          <HeroFigure text={fmt(left)} />
          <Meter value={lent ? returned / lent : 0} large label="Returned so far" />
          <p className="lent-foot">
            {lent ? `${fmt(returned)} returned of ${fmt(lent)}` : "Nothing lent right now"}
          </p>
        </div>
      </section>

      <section className="section">
        {active.length === 0 ? (
          <Empty
            icon="solar:hand-money-bold"
            title="No one owes you money"
            text="Lent cash to a friend? Add it here and we'll track what comes back."
            action={{ label: "Add money lent", onClick: openAdd }}
          />
        ) : (
          <ul className="list">
            {active.map((l) => {
              const color = resolveColor(l);
              const returnedShare = l.principal > 0 ? Math.min(1, l.totalPaid / l.principal) : 0;
              return (
                <li key={l.id} style={{ "--brand": color } as CSSProperties}>
                  <Link
                    className={`row lend-row${isLendOverdue(l, today) ? " is-overdue" : ""}`}
                    href={`/wealth/lent/${l.id}`}
                  >
                    <span className="lend-avatar">{l.icon || lendInitials(l.name)}</span>
                    <span className="row-body">
                      <span className="lend-row-top">
                        <span className="row-title row-title--strong">{l.name}</span>
                        <span className="lend-left">{fmt(lendLeft(l))}</span>
                      </span>
                      <span className="lend-bar">
                        <span style={{ width: `${returnedShare * 100}%` }} />
                      </span>
                      <span className="row-subtitle lend-due">{lendDueLabel(l, today, dates.day)}</span>
                    </span>
                    <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {settled.length > 0 && (
        <section className="section">
          <div className="section-head section-head--caption">
            <h2 className="section-caption">Settled</h2>
            <span className="section-meta">{settled.length}</span>
          </div>
          <ul className="list">
            {settled.map((l) => (
              <li key={l.id}>
                <Link className="row" href={`/wealth/lent/${l.id}`}>
                  <span className="row-icon row-icon--tint row-icon--done">
                    <Icon name="solar:check-circle-bold" />
                  </span>
                  <span className="row-body">
                    <span className="row-title">{l.name}</span>
                  </span>
                  <span className="row-value">Settled {fmt(l.principal)}</span>
                  <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LentFormSheet
        mode="add"
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSave={(f) =>
          addDebt.mutate({
            name: f.name,
            type: "lent",
            principal: f.principal,
            interestRate: 0,
            monthlyMin: 0,
            expectedPayoffDate: f.expectedPayoffDate,
            interestType: "flat",
            loanTenureMonths: null,
          })
        }
      />
    </Page>
  );
}
