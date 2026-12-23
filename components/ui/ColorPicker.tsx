"use client";

import { CAT_KEYS, catVar, type CatKey } from "@/lib/theme/dataViz";
import { useHaptic } from "@/lib/hooks/useHaptic";

interface ColorPickerProps {
  /** Currently assigned palette key, or null for the deterministic default. */
  value: CatKey | null;
  onChange: (value: CatKey | null) => void;
  className?: string;
}

/** 8 palette swatches + an "Auto" chip that clears the assignment (null). */
export function ColorPicker({ value, onChange, className = "" }: ColorPickerProps) {
  const haptic = useHaptic();

  const select = (key: CatKey | null) => {
    haptic.selection();
    onChange(key);
  };

  return (
    <div className={`color-picker ${className}`} role="group" aria-label="Colour">
      <button
        type="button"
        onClick={() => select(null)}
        aria-label="Automatic color"
        aria-pressed={value === null}
        className="chip-filter"
      >
        Auto
      </button>
      {CAT_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => select(key)}
          aria-label={`Color ${key}`}
          aria-pressed={value === key}
          className="color-swatch"
          style={{ background: catVar(key) }}
        />
      ))}
    </div>
  );
}
