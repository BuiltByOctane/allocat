"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/kit";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { parseAmountInput } from "@/lib/budget/amountInput";

export type AssetEntryType = "add_funds" | "withdraw" | "update_value";

const ENTRY: Record<AssetEntryType, { title: string; label: string }> = {
  add_funds: { title: "Add funds", label: "Amount to add" },
  withdraw: { title: "Withdraw", label: "Amount to withdraw" },
  update_value: { title: "Update value", label: "Current market value" },
};

const today = () => new Date().toISOString().split("T")[0];

/** Add funds / Withdraw / Update value (allocat-design asset-entry.js). */
export function AssetEntrySheet({
  open,
  entryType,
  currentValue,
  onClose,
  onSave,
}: {
  open: boolean;
  entryType: AssetEntryType;
  currentValue: number;
  onClose: () => void;
  onSave: (params: { entryType: AssetEntryType; amount: number; note: string | null; entryDate: string }) => Promise<void>;
}) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [entryDate, setEntryDate] = useState(today);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setNote("");
    setEntryDate(today());
    setError("");
    setSaving(false);
  }, [open]);

  const config = ENTRY[entryType];
  const value = parseAmountInput(amount, def.locale);
  const after =
    entryType === "add_funds" ? currentValue + value : entryType === "withdraw" ? currentValue - value : value;
  const hint =
    value === 0 || entryType === "update_value"
      ? `Current value: ${fmt(currentValue)}`
      : `New total will be ${fmt(Math.max(0, after))}`;

  async function save() {
    if (value <= 0) return fail("Enter an amount greater than 0.");
    if (entryType === "withdraw" && value > currentValue) return fail("Cannot withdraw more than the current value.");
    setSaving(true);
    setError("");
    try {
      await onSave({ entryType, amount: value, note: note.trim() || null, entryDate });
      haptic.success();
      onClose();
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  function fail(message: string) {
    setError(message);
    haptic.error();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={config.title}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <AmountField label={config.label} value={amount} onChange={setAmount} hint={hint} autoFocus />
        <label className="field">
          <span className="field-label">Date</span>
          <input
            className="field-input"
            type="date"
            value={entryDate}
            max={today()}
            onChange={(e) => setEntryDate(e.target.value || today())}
          />
        </label>
        <label className="field">
          <span className="field-label">
            Note <span>Optional</span>
          </span>
          <input
            className="field-input"
            maxLength={40}
            placeholder="e.g. Monthly SIP"
            autoComplete="off"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary" aria-busy={saving} disabled={saving}>
            Save
          </button>
        </div>
      </form>
    </Sheet>
  );
}
