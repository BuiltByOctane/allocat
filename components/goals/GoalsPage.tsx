"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Empty, Meter, Segmented } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { HeroFigure, PanelSkeleton, useWealthDates } from "@/components/wealth/parts";
import { useWealthAdd } from "@/components/wealth/WealthAdd";
import { GoalFormSheet } from "./GoalFormSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useGoalsData, useAddGoal } from "@/lib/hooks/useGoals";
import { useAddAssetEntry } from "@/lib/hooks/useAssetHistory";
import { resolveColor } from "@/lib/theme/dataViz";

export type GoalRow = {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  target_amount: number;
  current_amount: number;
  achieved_at: string | null;
  created_at: string;
};

/** Leading tile for a goal row: its emoji or a target glyph. */
export function GoalGlyph({ icon }: { icon?: string | null }) {
  return icon ? <span className="wealth-emoji">{icon}</span> : <Icon name="solar:target-bold" />;
}

/** Wealth → Goals panel (allocat-design insights.html #goals-panel). */
export default function GoalsPage({ overrideGoals }: { overrideGoals?: GoalRow[] }) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const dates = useWealthDates();
  const { data: fetched = [], isLoading } = useGoalsData();
  const goals = (overrideGoals ?? fetched) as GoalRow[];
  const addGoal = useAddGoal();
  const addEntry = useAddAssetEntry();
  const [tab, setTab] = useState<"active" | "achieved">("active");
  const [addOpen, setAddOpen] = useState(false);

  const openAdd = () => {
    haptic.light();
    setAddOpen(true);
  };
  useWealthAdd("Add goal", openAdd);

  const active = useMemo(() => goals.filter((g) => !g.achieved_at), [goals]);
  const achieved = useMemo(
    () => goals.filter((g) => g.achieved_at).sort((a, b) => (b.achieved_at ?? "").localeCompare(a.achieved_at ?? "")),
    [goals],
  );

  const saved = active.reduce((s, g) => s + Number(g.current_amount), 0);
  const target = active.reduce((s, g) => s + Number(g.target_amount), 0);
  const left = active.reduce((s, g) => s + Math.max(0, Number(g.target_amount) - Number(g.current_amount)), 0);

  const sheet = (
    <GoalFormSheet
      mode="add"
      open={addOpen}
      onClose={() => setAddOpen(false)}
      onSave={(f) =>
        addGoal.mutate(
          { name: f.name, targetAmount: f.targetAmount, icon: f.icon },
          {
            onSuccess: ({ id }) => {
              if (f.currentAmount > 0) addEntry.mutate({ assetId: id, entryType: "add_funds", amount: f.currentAmount });
            },
          },
        )
      }
    />
  );

  if (isLoading && !overrideGoals) return <PanelSkeleton />;

  if (goals.length === 0) {
    return (
      <>
        <Empty
          icon="solar:target-bold"
          title="No goals yet"
          text="Set a target you're saving toward (an emergency fund, a trip, a new phone) and track how close you are."
          action={{ label: "Add a goal", onClick: openAdd }}
        />
        {sheet}
      </>
    );
  }

  const list = tab === "active" ? active : achieved;

  return (
    <>
      <div className="card card--hero paw-watermark" role="group" aria-label="Saved toward goals" id="goals-hero">
        <div className="card-head">
          <span className="card-label">Saved toward goals</span>
          <span className="chip chip--positive">Counted in net worth</span>
        </div>
        <HeroFigure text={fmt(saved)} />
        <Meter value={target > 0 ? saved / target : 0} large label="All active goals progress" />
        <p className="card-foot">
          {active.length} active {active.length === 1 ? "goal" : "goals"}
          {target > 0 ? ` · ${fmt(left)} left of ${fmt(target)}` : ""}
        </p>
      </div>

      <section className="section">
        <div className="wealth-seg" id="goals-list-header">
          <Segmented
            label="Goals shown"
            value={tab}
            onChange={setTab}
            options={[
              { value: "active", label: <>Active<span>{active.length}</span></> },
              { value: "achieved", label: <>Achieved<span>{achieved.length}</span></> },
            ]}
          />
        </div>
        <ul className="list segmented-panel" key={tab}>
          {list.length === 0 ? (
            <li className="wealth-empty-row">
              {tab === "active" ? "No active goals. Tap + to add one." : "Goals you reach will show up here."}
            </li>
          ) : tab === "active" ? (
            list.map((g, i) => {
              const cur = Number(g.current_amount);
              const tgt = Number(g.target_amount);
              const share = tgt > 0 ? Math.min(1, cur / tgt) : 0;
              const color = resolveColor(g);
              return (
                <li key={g.id} style={{ "--brand": color, "--row-color": color } as CSSProperties}>
                  <Link
                    className="row row--progress"
                    href={`/wealth/goal/${g.id}`}
                    id={i === 0 ? "goals-goal-row-0" : undefined}
                  >
                    <span className="row-icon row-icon--tint">
                      <GoalGlyph icon={g.icon} />
                    </span>
                    <span className="row-body">
                      <span className="row-line">
                        <span className="row-title">{g.name}</span>
                        <span className="row-amount">{fmt(cur)}</span>
                      </span>
                      <span
                        className="meter"
                        role="meter"
                        aria-label={`${g.name} progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(share * 100)}
                      >
                        <span style={{ width: `${share * 100}%` }} />
                      </span>
                      <span className="row-subtitle">
                        {fmt(Math.max(0, tgt - cur))} left of {fmt(tgt)}
                      </span>
                    </span>
                    <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                  </Link>
                </li>
              );
            })
          ) : (
            list.map((g) => (
              <li key={g.id}>
                <Link className="row" href={`/wealth/goal/${g.id}`}>
                  <span className="row-icon row-icon--tint row-icon--done">
                    <GoalGlyph icon={g.icon} />
                  </span>
                  <span className="row-body">
                    <span className="row-title">{g.name}</span>
                    {g.achieved_at && (
                      <span className="row-subtitle">Achieved {dates.longDay(new Date(g.achieved_at))}</span>
                    )}
                  </span>
                  <span className="row-value">{fmt(Number(g.target_amount))}</span>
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
