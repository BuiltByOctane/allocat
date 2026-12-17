"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/kit";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, parseAmountInput } from "@/lib/budget/amountInput";
import type { CatKey } from "@/lib/theme/dataViz";

export interface DebtFormData {
  name: string;
  principal: number;
  color: string | null;
  /** Edit only — set when the user changed the remaining amount. */
  totalPaid?: number;
}

interface EditableDebt {
  id: string;
  name: string;
  color?: string | null;
  principal: number;
  totalPaid: number;
}

/** New debt (Wealth → Debt "+") and Edit debt (debt page) sheet. */
export function DebtFormSheet({
  mode,
  debt,
  open,
  onClose,
  onSave,
}: {
  mode: "add" | "edit";
  debt?: EditableDebt;
  open: boolean;
  onClose: () => void;
  onSave: (data: DebtFormData) => void;
}) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const locale = def.locale;
  const isEdit = mode === "edit" && !!debt;
  const [name, setName] = useState("");
  const [principal, setPrincipal] = useState("");
  const [remaining, setRemaining] = useState("");
  const [color, setColor] = useState<CatKey | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
     
    setName(isEdit ? debt.name : "");
    setPrincipal(isEdit ? amountToInput(debt.principal, locale) : "");
    setRemaining(isEdit ? amountToInput(Math.max(0, debt.principal - debt.totalPaid), locale) : "");
    setColor(isEdit ? ((debt.color as CatKey | null) ?? null) : null);
    setError("");
  // Keyed on the id: a background refetch must not wipe what the user is typing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, debt?.id]);

  function save() {
    const trimmed = name.trim();
    const principalNum = parseAmountInput(principal, locale);
    if (!trimmed) return fail("Name is required.");
    if (principalNum <= 0) return fail("Amount must be greater than 0.");
    let totalPaid: number | undefined;
    if (isEdit && remaining.trim() !== "") {
      const remainingNum = parseAmountInput(remaining, locale);
      if (remainingNum > principalNum) return fail("Remaining amount cannot be more than the amount.");
      const origRemaining = Math.max(0, debt.principal - debt.totalPaid);
      if (Math.abs(remainingNum - origRemaining) > 0.001) {
        totalPaid = Math.max(0, principalNum - remainingNum);
      }
    }
    onSave({ name: trimmed, principal: principalNum, color, totalPaid });
    haptic.success();
    onClose();
  }

  function fail(message: string) {
    setError(message);
    haptic.error();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={isEdit ? "Edit debt" : "New debt"}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field">
          <span className="field-label">Name</span>
          <input
            className="field-input"
            placeholder="e.g. Car Loan"
            maxLength={40}
            autoComplete="off"
            autoFocus={!isEdit}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <AmountField label="Amount" value={principal} onChange={setPrincipal} />
        {isEdit && (
          <>
            <AmountField
              label="Remaining amount"
              value={remaining}
              onChange={setRemaining}
              hint="Amount still owed. Adjusts the paid-to-date total."
            />
            <div className="field">
              <span className="field-label">Colour</span>
              <ColorPicker value={color} onChange={setColor} />
            </div>
          </>
        )}
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary">
            {isEdit ? "Save changes" : "Add debt"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
