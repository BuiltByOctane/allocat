"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

export interface OptionRowProps {
  label: string;
  /** Leading kit row icon. */
  leading: ReactNode;
  active: boolean;
  onSelect: () => void;
}

/** Single-select row inside a `.list.ob-options` radiogroup - tap selects and
 *  the caller moves on ("one tap, no forms"). */
export function OptionRow({ label, leading, active, onSelect }: OptionRowProps) {
  return (
    <button className="row ob-option" type="button" role="radio" aria-checked={active} onClick={onSelect}>
      {leading}
      <span className="row-body">
        <span className="row-title">{label}</span>
      </span>
      <Icon name="solar:check-circle-bold" className="ob-check" />
    </button>
  );
}
