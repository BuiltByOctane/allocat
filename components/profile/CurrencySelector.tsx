"use client";

import { useState } from "react";
import { Row, Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currency/catalog";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useUpdateCurrency } from "@/lib/hooks/useUpdateCurrency";

/** Preferences row: display currency, chosen from a sheet. Renders an `<li>`. */
export default function CurrencyRow() {
  const { code } = useCurrency();
  const update = useUpdateCurrency();
  const [open, setOpen] = useState(false);

  const active = code || DEFAULT_CURRENCY;
  const activeDef = CURRENCIES.find((c) => c.code === active) ?? CURRENCIES[0];

  return (
    <>
      <Row
        icon="solar:dollar-bold"
        tone="green"
        title="Currency"
        value={`${activeDef.code} ${activeDef.symbol}`}
        onClick={() => setOpen(true)}
        chevron
      />
      <Sheet open={open} onOpenChange={setOpen} title="Currency">
        <ul className="list me-options sheet-fill">
          {CURRENCIES.map((c) => {
            const selected = c.code === active;
            return (
              <li key={c.code}>
                <button
                  type="button"
                  className="row me-option"
                  aria-pressed={selected}
                  disabled={update.isPending}
                  onClick={() => {
                    if (!selected) update.mutate(c.code);
                    setOpen(false);
                  }}
                >
                  <span className="me-option-symbol">{c.symbol}</span>
                  <span className="row-body">
                    <span className="row-title">{c.label}</span>
                  </span>
                  <span className="row-value">{c.code}</span>
                  <span className="me-option-check">{selected && <Icon name="solar:check-linear" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {update.isError && (
          <p className="sheet-error" role="alert">
            {(update.error as Error).message}
          </p>
        )}
      </Sheet>
    </>
  );
}
