"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/kit";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useMakePayment } from "@/lib/hooks/useDebt";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, parseAmountInput } from "@/lib/budget/amountInput";

/**
 * Log a payment toward one debt (allocat-design debt-payment.js), or record
 * money a friend returned (lend.html "Record return", with Full/Half chips).
 * Both go through the same makePayment mutation.
 */
export function DebtPaymentSheet({
  open,
  onClose,
  debtId,
  remaining,
  variant = "debt",
}: {
  open: boolean;
  onClose: () => void;
  debtId: string;
  remaining: number;
  variant?: "debt" | "return";
}) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const makePayment = useMakePayment();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const isReturn = variant === "return";
  const title = isReturn ? "Record return" : "Log payment";

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the form each time the sheet opens
    setAmount("");
    setError("");
  }, [open]);

  function save() {
    const value = parseAmountInput(amount, def.locale);
    if (value <= 0) return fail("Enter an amount greater than 0.");
    if (value > remaining + 0.001)
      return fail(
        isReturn
          ? `That's more than the ${fmt(remaining)} still owed.`
          : `Payment cannot be more than the remaining ${fmt(remaining)}.`,
      );
    makePayment.mutate({ id: debtId, amount: value });
    haptic.success();
    onClose();
  }

  function fail(message: string) {
    setError(message);
    haptic.error();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={title}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <AmountField
          label={isReturn ? "Amount returned" : "Amount paid"}
          value={amount}
          onChange={setAmount}
          hint={`${fmt(remaining)} ${isReturn ? "still owed" : "remaining"}`}
          autoFocus
        />
        {isReturn && (
          <div className="chip-row return-chips">
            <button
              type="button"
              className="chip-filter"
              onClick={() => setAmount(amountToInput(remaining, def.locale))}
            >
              Full amount
            </button>
            <button
              type="button"
              className="chip-filter"
              onClick={() => setAmount(amountToInput(Math.round((remaining / 2) * 100) / 100, def.locale))}
            >
              Half
            </button>
          </div>
        )}
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary">
            {title}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
