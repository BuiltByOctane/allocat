"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Meter, NavBar, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { DetailMenu, DetailNotFound, DetailSkeleton, HeroFigure } from "@/components/wealth/parts";
import { DebtFormSheet } from "./DebtFormSheet";
import { DebtPaymentSheet } from "./DebtPaymentSheet";
import { DebtPaymentHistory } from "./DebtPaymentHistory";
import type { Debt } from "./DebtPage";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useDebtData, useDeleteDebt, useUpdateDebt } from "@/lib/hooks/useDebt";
import { resolveColor } from "@/lib/theme/dataViz";

const BACK = "/wealth?tab=debt";

/** Debt detail page (allocat-design debt.html): remaining, progress, payments. */
export default function DebtDetailPage({ debtId }: { debtId: string }) {
  const router = useRouter();
  const { data, isLoading } = useDebtData();
  const debt = (data as Debt[] | undefined)?.find((d) => d.id === debtId);

  // Money lent lives on its own page.
  const isLent = debt?.type === "lent";
  useEffect(() => {
    if (isLent) router.replace(`/wealth/lent/${debtId}`);
  }, [isLent, debtId, router]);

  if (isLoading || isLent) return <DetailSkeleton backHref={BACK} />;
  if (!debt) return <DetailNotFound backHref={BACK} icon="solar:card-bold" title="Debt not found" backLabel="Back to Debt" />;
  return <DebtContent debt={debt} />;
}

function DebtContent({ debt }: { debt: Debt }) {
  const router = useRouter();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const updateDebt = useUpdateDebt();
  const deleteDebt = useDeleteDebt();
  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const remaining = Math.max(0, debt.principal - debt.totalPaid);
  const share = debt.principal > 0 ? debt.totalPaid / debt.principal : 0;
  const status = debt.isClosed ? "Closed" : share >= 1 ? "Cleared" : "Paying down";
  const tint = resolveColor(debt);

  return (
    <Page className="wealth-detail">
      <NavBar
        backHref={BACK}
        action={
          <DetailMenu
            label="Debt options"
            items={[
              { label: "Edit", icon: "solar:pen-linear", onSelect: () => setEditOpen(true) },
              {
                label: debt.isClosed ? "Reopen debt" : "Close debt",
                icon: "solar:check-circle-linear",
                onSelect: () => {
                  haptic.success();
                  updateDebt.mutate({ id: debt.id, updates: { is_closed: !debt.isClosed } });
                },
              },
              {
                label: "Delete",
                icon: "solar:trash-bin-trash-linear",
                danger: true,
                onSelect: () => {
                  deleteDebt.mutate(debt.id);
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
          <h1 className="page-title wealth-detail-title">
            {debt.icon ? `${debt.icon} ` : ""}
            {debt.name}
          </h1>
        </div>
      </div>

      <section className="section">
        <div
          className="card card--hero"
          role="group"
          aria-label="Remaining amount"
          style={{ "--brand": tint } as CSSProperties}
        >
          <div className="card-head">
            <span className="card-label">Remaining</span>
            <span className={`chip ${debt.isClosed ? "chip--neutral" : "chip--positive"}`}>{status}</span>
          </div>
          <HeroFigure text={fmt(remaining)} />
          <Meter value={share} large label="Paid off" />
          <p className="card-foot">
            {fmt(debt.totalPaid)} paid of {fmt(debt.principal)}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Payment history</h2>
        </div>
        <DebtPaymentHistory debtId={debt.id} tint={tint} />
      </section>

      <footer className="action-bar">
        <button
          type="button"
          className="btn btn--primary"
          disabled={debt.isClosed || remaining === 0}
          onClick={() => {
            haptic.light();
            setPayOpen(true);
          }}
        >
          <Icon name="solar:add-circle-linear" />
          Log payment
        </button>
      </footer>

      <DebtFormSheet
        mode="edit"
        debt={debt}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSave={(f) =>
          updateDebt.mutate({
            id: debt.id,
            updates: {
              name: f.name,
              principal: f.principal,
              color: f.color,
              ...(f.totalPaid !== undefined ? { total_paid: f.totalPaid } : {}),
            },
          })
        }
      />
      <DebtPaymentSheet open={payOpen} onClose={() => setPayOpen(false)} debtId={debt.id} remaining={remaining} />
    </Page>
  );
}
