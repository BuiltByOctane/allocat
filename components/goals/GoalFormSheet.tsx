"use client";

import { useCallback, useEffect, useState } from "react";
import { Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { ColorPicker } from "@/components/ui/ColorPicker";
import EmojiPickerModal from "@/components/ui/EmojiPickerModal";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, parseAmountInput } from "@/lib/budget/amountInput";
import type { CatKey } from "@/lib/theme/dataViz";

export interface GoalFormData {
  name: string;
  targetAmount: number;
  currentAmount: number;
  icon: string | null;
  color: string | null;
}

interface EditableGoal {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  target_amount: number;
  current_amount: number;
}

/** New goal (Wealth → Goals "+") and Edit goal (goal page). */
export function GoalFormSheet({
  mode,
  goal,
  open,
  onClose,
  onSave,
}: {
  mode: "add" | "edit";
  goal?: EditableGoal;
  open: boolean;
  onClose: () => void;
  onSave: (data: GoalFormData) => void;
}) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const locale = def.locale;
  const isEdit = mode === "edit" && !!goal;
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const formRef = useCallback(
    (n: HTMLFormElement | null) => setContentNode(n?.closest<HTMLDivElement>(".sheet") ?? null),
    [],
  );
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [saved, setSaved] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [color, setColor] = useState<CatKey | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
     
    setName(isEdit ? goal.name : "");
    setTarget(isEdit ? amountToInput(Number(goal.target_amount), locale) : "");
    setSaved(isEdit ? amountToInput(Number(goal.current_amount), locale) : "");
    setIcon(isEdit ? (goal.icon ?? null) : null);
    setColor(isEdit ? ((goal.color as CatKey | null) ?? null) : null);
    setError("");
  // Keyed on the id: a background refetch must not wipe what the user is typing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, goal?.id]);

  function save() {
    const trimmed = name.trim();
    const targetNum = parseAmountInput(target, locale);
    if (!trimmed) return fail("Name is required.");
    if (targetNum <= 0) return fail("Target amount must be greater than 0.");
    onSave({ name: trimmed, targetAmount: targetNum, currentAmount: parseAmountInput(saved, locale), icon, color });
    haptic.success();
    onClose();
  }

  function fail(message: string) {
    setError(message);
    haptic.error();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={isEdit ? "Edit goal" : "New goal"}>
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="budget-cat-sheet-name">
          <button
            type="button"
            className="budget-cat-icon-btn pressable"
            aria-label="Choose emoji"
            onClick={() => setEmojiOpen(true)}
          >
            {icon ? <span>{icon}</span> : <Icon name="solar:target-linear" />}
          </button>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="field-input"
              placeholder="e.g. Emergency Fund"
              maxLength={40}
              autoComplete="off"
              autoFocus={!isEdit}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </div>
        <AmountField label="Target" value={target} onChange={setTarget} />
        <AmountField
          label="Saved so far"
          value={saved}
          onChange={setSaved}
          optional={!isEdit}
          hint={isEdit ? "Tracked as an asset in Net worth." : undefined}
        />
        {isEdit && (
          <div className="field">
            <span className="field-label">Colour</span>
            <ColorPicker value={color} onChange={setColor} />
          </div>
        )}
        {!isEdit && <p className="sheet-note">Tracked as an asset in Net worth.</p>}
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary">
            {isEdit ? "Save changes" : "Add goal"}
          </button>
        </div>
      </form>
      <EmojiPickerModal
        isOpen={emojiOpen}
        onClose={() => setEmojiOpen(false)}
        onSelect={(e) => {
          setIcon(e);
          setEmojiOpen(false);
        }}
        container={contentNode}
      />
    </Sheet>
  );
}

/** Add savings toward a goal (allocat-design goal-saving.js). */
export function GoalSavingSheet({
  open,
  onClose,
  leftText,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  leftText: string;
  onSave: (amount: number) => Promise<void>;
}) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setError("");
    setSaving(false);
  }, [open]);

  async function save() {
    const value = parseAmountInput(amount, def.locale);
    if (value <= 0) {
      setError("Enter an amount greater than 0.");
      haptic.error();
      return;
    }
    setSaving(true);
    try {
      await onSave(value);
      haptic.success();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      haptic.error();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title="Add savings">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <AmountField label="Amount added" value={amount} onChange={setAmount} hint={leftText} autoFocus />
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary" aria-busy={saving} disabled={saving}>
            Add savings
          </button>
        </div>
      </form>
    </Sheet>
  );
}
