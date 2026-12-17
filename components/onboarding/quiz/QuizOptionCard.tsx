"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

export interface QuizOptionCardProps {
  label: string;
  /** Leading emoji tile, or a custom leading element (e.g. a kit row icon). */
  emoji?: string;
  leading?: ReactNode;
  active: boolean;
  onSelect: () => void;
}

/** Single-select row (Q1 Habit, Q3 Dream, payday) inside a `.list.ob-options`
 *  radiogroup - tap selects and the caller auto-advances ("one tap, no forms"). */
export function QuizOptionCard({ label, emoji, leading, active, onSelect }: QuizOptionCardProps) {
  return (
    <button className="row ob-option" type="button" role="radio" aria-checked={active} onClick={onSelect}>
      {leading ??
        (emoji ? (
          <span className="ob-emoji" aria-hidden="true">
            {emoji}
          </span>
        ) : null)}
      <span className="row-body">
        <span className="row-title">{label}</span>
      </span>
      <Icon name="solar:check-circle-bold" className="ob-check" />
    </button>
  );
}
