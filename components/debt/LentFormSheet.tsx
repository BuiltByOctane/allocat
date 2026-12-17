"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/kit";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, parseAmountInput } from "@/lib/budget/amountInput";

export interface LentFormData {
  name: string;
  principal: number;
  expectedPayoffDate: string | null;
}

/** Money lent: add (Lent page "+") and edit (a person's page). */
export function LentFormSheet({
  mode,
  lent,
  open,
  onClose,
  onSave,
}: {
  mode: "add" | "edit";
  lent?: { id: string; name: string; principal: number; expectedPayoffDate?: string | null };
  open: boolean;
  onClose: () => void;
  onSave: (data: LentFormData) => void;
}) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const isEdit = mode === "edit" && !!lent;
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
     
    setName(isEdit ? lent.name : "");
    setAmount(isEdit ? amountToInput(lent.principal, def.locale) : "");
    setDue(isEdit ? (lent.expectedPayoffDate ?? "").slice(0, 10) : "");
    setError("");
  // Keyed on the id: a background refetch must not wipe what the user is typing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, lent?.id]);

  function save() {
    const trimmed = name.trim();
    const principal = parseAmountInput(amount, def.locale);
    if (!trimmed) return fail("Who did you lend to?");
    if (principal <= 0) return fail("Enter an amount greater than 0.");
    onSave({ name: trimmed, principal, expectedPayoffDate: due || null });
    haptic.success();
    onClose();
  }

  function fail(message: string) {
    setError(message);
    haptic.error();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={isEdit ? "Edit" : "Money lent"}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field">
          <span className="field-label">Who</span>
          <input
            className="field-input"
            placeholder="e.g. Rahul"
            maxLength={40}
            autoComplete="off"
            autoFocus={!isEdit}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <AmountField label="Amount lent" value={amount} onChange={setAmount} />
        <label className="field">
          <span className="field-label">
            Expected back by <span>Optional</span>
          </span>
          <input className="field-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary">
            Save
          </button>
        </div>
      </form>
    </Sheet>
  );
}
