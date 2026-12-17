"use client";

import { useState } from "react";
import { Drawer } from "vaul";
import { Icon } from "@/components/ui/Icon";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Optional sub-label shown below the label */
  description?: string;
  /** Optional emoji/icon prefix */
  icon?: string | null;
}

interface BottomSheetSelectProps<T extends string = string> {
  /** Optional id for the trigger button */
  id?: string;
  /** Displayed on the trigger button when nothing is selected */
  placeholder?: string;
  /** Label shown at the top of the sheet */
  title: string;
  options: SelectOption<T>[];
  value: T | "";
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Optional className override for the trigger button */
  className?: string;
}

export function BottomSheetSelect<T extends string = string>({
  id,
  placeholder = "Select…",
  title,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: BottomSheetSelectProps<T>) {
  const [open, setOpen] = useState(false);

  const selected = options.find((o) => o.value === value);

  return (
    <Drawer.Root repositionInputs={false} open={open} onOpenChange={setOpen}>
      <Drawer.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className={className ?? "field-input field-select"}
        >
          <span className={selected ? undefined : "field-select-placeholder"}>
            {selected ? `${selected.icon ? selected.icon + " " : ""}${selected.label}` : placeholder}
          </span>
          <Icon name="solar:alt-arrow-down-linear" className="field-select-chevron" />
        </button>
      </Drawer.Trigger>

      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content aria-describedby={undefined} className="sheet sheet-select">
          <div className="sheet-handle" aria-hidden />
          <div className="sheet-header">
            <Drawer.Title className="sheet-title">{title}</Drawer.Title>
            <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
              <Icon name="solar:close-linear" />
            </Drawer.Close>
          </div>

          <ul className="list list--flush sheet-select-list">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onChange(opt.value as T);
                      setOpen(false);
                    }}
                    className="row"
                  >
                    {opt.icon && <span className="sheet-select-emoji">{opt.icon}</span>}
                    <span className="row-body">
                      <span className="row-title">{opt.label}</span>
                      {opt.description && <span className="row-subtitle">{opt.description}</span>}
                    </span>
                    {isSelected && <Icon name="solar:check-read-linear" className="sheet-select-check" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
