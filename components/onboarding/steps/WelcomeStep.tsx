"use client";

import { BrandMark } from "@/components/brand/Brand";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { currencyUnitWord } from "../copy";

/** Step 1: app icon, title, one line and "Get started". */
export function WelcomeStep({ onNext }: { onNext: () => void }) {
  const { def } = useCurrency();
  return (
    <>
      <div className="ob-hello">
        <span className="auth-app-icon ob-app-icon">
          <BrandMark />
        </span>
        <h1 className="ob-title">Welcome to AlloCat</h1>
        <p className="ob-body">Give every {currencyUnitWord(def.label)} a purpose.</p>
      </div>
      <div className="ob-actions btn-stack">
        <button className="btn btn--primary" type="button" onClick={onNext}>
          Get started
        </button>
      </div>
    </>
  );
}
