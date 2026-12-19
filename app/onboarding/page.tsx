"use client";

import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { CurrencyProvider } from "@/lib/providers/CurrencyProvider";

export default function OnboardingPage() {
  // Onboarding sits outside the (app) shell; the provider gives the amount
  // field and the plan preview the account's currency.
  return (
    <CurrencyProvider>
      <OnboardingFlow />
    </CurrencyProvider>
  );
}
