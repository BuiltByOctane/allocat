"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Meter, NavBar, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { DetailMenu, DetailNotFound, DetailSkeleton, HeroFigure, useWealthDates } from "@/components/wealth/parts";
import { LentFormSheet } from "./LentFormSheet";
import { DebtPaymentSheet } from "./DebtPaymentSheet";
import { DebtPaymentHistory } from "./DebtPaymentHistory";
import type { Debt } from "./DebtPage";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useDebtData, useDeleteDebt, useUpdateDebt } from "@/lib/hooks/useDebt";
import { resolveColor } from "@/lib/theme/dataViz";
import { isLendOverdue, isLendSettled, lendDueLabel, lendLeft } from "@/lib/wealth/wealth";

const BACK = "/wealth/lent";

/** One person's lend (allocat-design lend.html): what they still owe, returns. */
export default function LendPage({ lendId }: { lendId: string }) {
  const router = useRouter();
  const { data, isLoading } = useDebtData();
  const lend = (data as Debt[] | undefined)?.find((d) => d.id === lendId);

  // A regular debt opened on this route goes to its own page.
  const isDebt = Boolean(lend && lend.type !== "lent");
  useEffect(() => {
    if (isDebt) router.replace(`/wealth/debt/${lendId}`);
  }, [isDebt, lendId, router]);

  if (isLoading || isDebt) return <DetailSkeleton backHref={BACK} />;
  if (!lend)
    return <DetailNotFound backHref={BACK} icon="solar:hand-money-bold" title="Not found" backLabel="Back to Lent" />;
  return <LendContent lend={lend} />;
}

function LendContent({ lend }: { lend: Debt }) {
  const router = useRouter();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const dates = useWealthDates();
  const updateDebt = useUpdateDebt();
  const deleteDebt = useDeleteDebt();
  const [editOpen, setEditOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);

  const left = lendLeft(lend);
  const settled = isLendSettled(lend);
  const today = new Date();
  const statusTone = settled ? "positive" : isLendOverdue(lend, today) ? "warning" : "neutral";
  const returnedShare = lend.principal > 0 ? Math.min(1, lend.totalPaid / lend.principal) : 0;
  const tint = resolveColor(lend);

  return (
    <Page className="wealth-detail">
      <NavBar
        backHref={BACK}
        action={
          <DetailMenu
            label="Options"
            items={[
              { label: "Edit", icon: "solar:pen-linear", onSelect: () => setEditOpen(true) },
              {
                label: lend.isClosed ? "Reopen" : "Mark as settled",
                icon: "solar:check-circle-linear",
                onSelect: () => {
                  haptic.success();
                  updateDebt.mutate({ id: lend.id, updates: { is_closed: !lend.isClosed } });
                },
              },
              {
                label: "Delete",
                icon: "solar:trash-bin-trash-linear",
                danger: true,
                onSelect: () => {
                  deleteDebt.mutate(lend.id);
                  haptic.success();
                  router.replace(BACK);
                },
              },
            ]}
          />
        }
      />

      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title wealth-detail-title">{lend.name}</h1>
        </div>
      </div>

      <section className="section">
        <div
          className="card card--hero lend-hero"
          role="group"
          aria-label="Still owed to you"
          style={{ "--brand": tint } as CSSProperties}
        >
          <div className="card-head">
            <span className="card-label">Owes you</span>
            <span className={`chip chip--${statusTone}`}>{lendDueLabel(lend, today, dates.day)}</span>
          </div>
          <HeroFigure text={fmt(left)} />
          <Meter value={returnedShare} large label="Returned so far" />
          <p className="lent-foot">
            {lend.isClosed
              ? `Settled · ${fmt(lend.principal)} lent`
              : `${fmt(Math.min(lend.totalPaid, lend.principal))} returned of ${fmt(lend.principal)}`}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Returns</h2>
        </div>
        <DebtPaymentHistory debtId={lend.id} tint={tint} variant="return" />
      </section>

      {!settled && (
        <footer className="action-bar">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              haptic.light();
              setReturnOpen(true);
            }}
          >
            <Icon name="solar:add-circle-linear" />
            Record return
          </button>
        </footer>
      )}

      <LentFormSheet
        mode="edit"
        lent={lend}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSave={(f) =>
          updateDebt.mutate({
            id: lend.id,
            updates: { name: f.name, principal: f.principal, expected_payoff_date: f.expectedPayoffDate },
          })
        }
      />
      <DebtPaymentSheet
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        debtId={lend.id}
        remaining={left}
        variant="return"
      />
    </Page>
  );
}
