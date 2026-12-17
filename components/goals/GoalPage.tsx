"use client";

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Meter, NavBar, Page } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { DetailMenu, DetailNotFound, DetailSkeleton, HeroFigure, useWealthDates } from "@/components/wealth/parts";
import { GoalFormSheet, GoalSavingSheet } from "./GoalFormSheet";
import type { GoalRow } from "./GoalsPage";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useGoalsData, useUpdateGoal, useDeleteGoal, useUpdateGoalIcon, useAchieveGoalAsset } from "@/lib/hooks/useGoals";
import { useAssetHistory, useAddAssetEntry } from "@/lib/hooks/useAssetHistory";
import { resolveColor } from "@/lib/theme/dataViz";
import { parseDay } from "@/lib/wealth/wealth";

const BACK = "/wealth?tab=goals";

const ENTRY_LABEL: Record<string, string> = {
  initial: "Started",
  add_funds: "Added savings",
  withdraw: "Withdrawn",
  update_value: "Saved total updated",
};

/** Goal detail page (allocat-design goal.html): saved, progress, history. */
export default function GoalPage({ goalId }: { goalId: string }) {
  const { data, isLoading } = useGoalsData();
  const goal = (data as GoalRow[] | undefined)?.find((g) => g.id === goalId);
  if (isLoading) return <DetailSkeleton backHref={BACK} />;
  if (!goal) return <DetailNotFound backHref={BACK} icon="solar:target-bold" title="Goal not found" backLabel="Back to Goals" />;
  return <GoalContent goal={goal} />;
}

function GoalContent({ goal }: { goal: GoalRow }) {
  const router = useRouter();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const dates = useWealthDates();
  const updateGoal = useUpdateGoal();
  const updateIcon = useUpdateGoalIcon();
  const deleteGoal = useDeleteGoal();
  const achieve = useAchieveGoalAsset();
  const addEntry = useAddAssetEntry();
  const { data: history, isLoading: historyLoading } = useAssetHistory(goal.id, 30);
  const [editOpen, setEditOpen] = useState(false);
  const [savingOpen, setSavingOpen] = useState(false);
  const [confirmAchieve, setConfirmAchieve] = useState(false);

  const isAchieved = Boolean(goal.achieved_at);
  const saved = Number(goal.current_amount);
  const target = Number(goal.target_amount);
  const toGo = Math.max(0, target - saved);
  // Achieving withdraws the savings, so an achieved goal shows its target.
  const shown = isAchieved ? target : saved;
  const share = isAchieved ? 1 : target > 0 ? Math.min(1, saved / target) : 0;
  const tint = resolveColor(goal);
  const entries = (history ?? []).filter((e) => !(e.entry_type === "initial" && Number(e.running_total) === 0));

  return (
    <Page className="wealth-detail">
      <NavBar
        backHref={BACK}
        action={
          <DetailMenu
            label="Goal options"
            items={[
              { label: "Edit", icon: "solar:pen-linear", onSelect: () => setEditOpen(true), hidden: isAchieved },
              {
                label: "Mark achieved",
                icon: "solar:cup-star-linear",
                hidden: isAchieved,
                onSelect: () => {
                  haptic.heavy();
                  setConfirmAchieve(true);
                },
              },
              {
                label: "Delete",
                icon: "solar:trash-bin-trash-linear",
                danger: true,
                onSelect: () => {
                  deleteGoal.mutate(goal.id);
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
            {goal.icon ? `${goal.icon} ` : ""}
            {goal.name}
          </h1>
        </div>
      </div>

      <section className="section">
        <div
          className="card card--hero"
          role="group"
          aria-label={isAchieved ? "Goal reached" : "Saved amount"}
          style={{ "--brand": tint } as CSSProperties}
        >
          <div className="card-head">
            <span className="card-label">{isAchieved ? "Reached" : "Saved"}</span>
            <span className="chip chip--positive">{isAchieved ? "Achieved" : "In progress"}</span>
          </div>
          <HeroFigure text={fmt(shown)} />
          <Meter value={share} large label="Goal progress" />
          <p className="card-foot">
            {isAchieved && goal.achieved_at
              ? `Achieved ${dates.longDay(new Date(goal.achieved_at))}`
              : `${fmt(toGo)} left of ${fmt(target)}`}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Savings history</h2>
        </div>
        <ul className="list" style={{ "--row-color": tint } as CSSProperties}>
          {entries.length === 0 ? (
            <li className="wealth-empty-row">{historyLoading ? "Loading…" : "No savings yet."}</li>
          ) : (
            entries.map((e) => {
              const day = parseDay(e.entry_date);
              const sign = e.entry_type === "add_funds" ? "+" : e.entry_type === "withdraw" ? "−" : "";
              const isMove = sign !== "";
              return (
                <li key={e.id}>
                  <div className="row">
                    <span className="row-icon row-icon--tint">
                      {e.entry_type === "withdraw" ? (
                        <Icon name="solar:minus-circle-bold" />
                      ) : (
                        <Icon name="solar:wallet-money-bold" />
                      )}
                    </span>
                    <span className="row-body">
                      <span className="row-title">
                        {e.note || ENTRY_LABEL[e.entry_type] || e.entry_type}
                      </span>
                      <span className="row-subtitle">{day ? dates.longDay(day) : ""}</span>
                    </span>
                    <span
                      className={`row-amount wealth-entry-amount${e.entry_type === "add_funds" ? " text-positive" : ""}`}
                    >
                      {isMove ? `${sign}${fmt(Number(e.amount))}` : fmt(Number(e.running_total))}
                    </span>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </section>

      {!isAchieved && (
        <footer className="action-bar">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              haptic.light();
              setSavingOpen(true);
            }}
          >
            <Icon name="solar:add-circle-linear" />
            Add savings
          </button>
        </footer>
      )}

      <GoalFormSheet
        mode="edit"
        goal={goal}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSave={(f) => {
          updateGoal.mutate({
            id: goal.id,
            updates: {
              name: f.name,
              target_amount: f.targetAmount,
              ...(f.currentAmount !== saved ? { current_amount: f.currentAmount } : {}),
              color: f.color,
            },
          });
          if (f.icon && f.icon !== (goal.icon ?? null)) updateIcon.mutate({ id: goal.id, icon: f.icon });
        }}
      />
      <GoalSavingSheet
        open={savingOpen}
        onClose={() => setSavingOpen(false)}
        leftText={`${fmt(toGo)} left`}
        onSave={async (amount) => {
          await addEntry.mutateAsync({ assetId: goal.id, entryType: "add_funds", amount });
        }}
      />
      <ConfirmDrawer
        isOpen={confirmAchieve}
        onClose={() => setConfirmAchieve(false)}
        onConfirm={() => {
          achieve.mutate(goal.id);
          setConfirmAchieve(false);
        }}
        title={`Mark "${goal.name}" achieved?`}
        description={`This withdraws ${fmt(saved)} from net worth and archives the goal. Linked budget items lose their link.`}
        confirmText="Mark achieved"
      />
    </Page>
  );
}
