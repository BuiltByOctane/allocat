"use client";

import { useState } from "react";
import { ChipFilters, Empty, NavBar, Page, PageHead, Section } from "@/components/kit";
import ActivityLogItem from "./ActivityLogItem";
import ActivityDetailSheet from "./ActivityDetailSheet";
import { useActivityLogs, type ActivityFilter, type SelectedMonth } from "@/lib/hooks/useActivityLogs";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { groupByLabel, notificationGroup } from "@/lib/notify/inboxFormat";
import type { ActivityLogRow } from "@/lib/db";

type CategoryChip = ActivityFilter["category"];

const CATEGORY_CHIPS: { label: string; value: CategoryChip }[] = [
  { label: "All", value: "all" },
  { label: "Budget", value: "budget" },
  { label: "Net Worth", value: "net_worth" },
  { label: "Goals", value: "goals" },
  { label: "Debts", value: "debts" },
];

const ALL_TIME = "__all__";

function monthKey(m: SelectedMonth) {
  return `${m.year}-${m.month}`;
}

interface ActivityPageProps {
  overrideLogs?: ActivityLogRow[];
}

export default function ActivityPage({ overrideLogs }: ActivityPageProps) {
  const { def } = useCurrency();
  const locale = def.locale;
  const [now] = useState(() => Date.now());
  const [filter, setFilter] = useState<ActivityFilter>({
    category: "all",
    selectedMonth: null,
  });
  const [selectedLog, setSelectedLog] = useState<ActivityLogRow | null>(null);

  const { data: fetchedLogs, isLoading, availableMonths } = useActivityLogs(filter);
  const logs = overrideLogs ?? fetchedLogs ?? [];
  // Calendar days, like the rest of the activity log (not budget cycles).
  const groups = groupByLabel(logs, (l) => notificationGroup(new Date(l.created_at).getTime(), now, locale));

  const monthLabel = (m: SelectedMonth) =>
    new Date(m.year, m.month, 1).toLocaleDateString(locale, { month: "short", year: "numeric" });
  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });

  return (
    <Page className="activity">
      <NavBar backHref="/profile" />
      <PageHead title="Activity" subtitle="Action history" />

      <Section className="activity-filters">
        <div id="activity-category-chips">
          <ChipFilters
            label="Filter by area"
            options={CATEGORY_CHIPS}
            value={filter.category}
            onChange={(category) => setFilter((f) => ({ ...f, category }))}
          />
        </div>
        {availableMonths.length > 0 && (
          <div className="activity-months">
            <ChipFilters
              label="Filter by month"
              options={[
                { label: "All Time", value: ALL_TIME },
                ...availableMonths.map((m) => ({ label: monthLabel(m), value: monthKey(m) })),
              ]}
              value={filter.selectedMonth ? monthKey(filter.selectedMonth) : ALL_TIME}
              onChange={(v) =>
                setFilter((f) => ({
                  ...f,
                  selectedMonth: v === ALL_TIME ? null : (availableMonths.find((m) => monthKey(m) === v) ?? null),
                }))
              }
            />
          </div>
        )}
      </Section>

      <div id="activity-log-list" className="activity-list" aria-live="polite">
        {isLoading && !overrideLogs && (
          <div className="skel-stack" aria-busy="true" aria-label="Loading">
            <span className="skel" style={{ height: 18, width: 110 }} />
            <span className="skel" style={{ height: 240, borderRadius: 20 }} />
          </div>
        )}

        {!(isLoading && !overrideLogs) && groups.length === 0 && (
          <Empty icon="solar:history-bold" title="No activity yet" text="Actions you take will appear here." />
        )}

        {groups.map(({ label, items }, gi) => (
          <Section key={label} id={gi === 0 ? "activity-first-group" : undefined}>
            <div className="section-head section-head--caption">
              <h2 className="section-caption">{label}</h2>
              <span className="section-meta">
                {items.length} {items.length === 1 ? "action" : "actions"}
              </span>
            </div>
            <ul className="list">
              {items.map((log, li) => (
                <ActivityLogItem
                  key={log.id}
                  id={gi === 0 && li === 0 ? "activity-first-item" : undefined}
                  log={log}
                  time={timeOf(log.created_at)}
                  onClick={() => setSelectedLog(log)}
                />
              ))}
            </ul>
          </Section>
        ))}
      </div>

      <ActivityDetailSheet log={selectedLog} open={selectedLog !== null} onClose={() => setSelectedLog(null)} />
    </Page>
  );
}
