"use client";

import type { ReactNode } from "react";
import { Switch, type RowTone } from "@/components/kit";
import { Icon, type SolarIconName } from "@/components/ui/Icon";

/** A settings row (`<li>`) with a trailing switch; tapping anywhere on the row toggles it. */
export function SwitchRow({
  icon,
  tone,
  title,
  subtitle,
  checked,
  onChange,
}: {
  icon: SolarIconName;
  tone: RowTone;
  title: string;
  subtitle?: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <li>
      <label className="row">
        <span className={`row-icon tone-${tone}`}>
          <Icon name={icon} />
        </span>
        <span className="row-body">
          <span className="row-title">{title}</span>
          {subtitle ? <span className="row-subtitle">{subtitle}</span> : null}
        </span>
        <Switch checked={checked} onChange={onChange} label={title} />
      </label>
    </li>
  );
}
