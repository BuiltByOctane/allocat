"use client";

import { Icon, type SolarIconName } from "@/components/ui/Icon";
import type { ActivityLogRow } from "@/lib/db";

type Area = ActivityLogRow["category"];

/** Tile, colour and label per activity area (activity.html). */
export const ACTIVITY_AREAS: Record<Area, { label: string; icon: SolarIconName; color: string }> = {
  budget: { label: "Budget", icon: "solar:bill-list-bold", color: "blue" },
  net_worth: { label: "Net Worth", icon: "solar:buildings-2-bold", color: "purple" },
  goals: { label: "Goals", icon: "solar:flag-bold", color: "lime" },
  debts: { label: "Debts", icon: "solar:card-bold", color: "orange" },
};

export function areaOf(category: Area) {
  return ACTIVITY_AREAS[category] ?? ACTIVITY_AREAS.budget;
}

/** Tinted tile for an activity area (colour from `data-item-color`). */
export function ActivityTile({ category }: { category: Area }) {
  const area = areaOf(category);
  return (
    <span className="row-icon row-icon--tint" data-item-color={area.color} aria-hidden>
      <Icon name={area.icon} />
    </span>
  );
}

interface ActivityLogItemProps {
  log: ActivityLogRow;
  time: string;
  onClick: () => void;
  id?: string;
}

/** One `li > button.row.activity-row`: two-line title, "<b>Area</b> · time". */
export default function ActivityLogItem({ log, time, onClick, id }: ActivityLogItemProps) {
  const area = areaOf(log.category);
  return (
    <li id={id}>
      <button
        type="button"
        className="row activity-row"
        data-item-color={area.color}
        aria-haspopup="dialog"
        onClick={onClick}
      >
        <ActivityTile category={log.category} />
        <span className="row-body">
          <span className="row-title">{log.title}</span>
          <span className="row-subtitle">
            <b>{area.label}</b> · {time}
          </span>
        </span>
        <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
      </button>
    </li>
  );
}
