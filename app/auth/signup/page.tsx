"use client";

import { useState } from "react";
import { signup } from "@/lib/actions/auth";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import {
  AuthShell,
  AuthField,
  AuthError,
  AuthSubmit,
  AuthDivider,
  PasswordField,
} from "@/components/auth/AuthShell";

const FORM_ID = "signup-form";

export default function SignupPage() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const haptic = useHaptic();

  function showError(message: string) {
    setErrorMsg(message);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(formData: FormData) {
    haptic.light();
    setIsPending(true);
    setErrorMsg(null);
    const res = await signup(formData);
    if (res?.error) {
      haptic.error();
      showError(res.error);
      setIsPending(false);
    } else {
      haptic.success();
    }
  }

  return (
    <AuthShell
      eyebrow="Create account"
      eyebrowIcon="solar:user-plus-linear"
      title="Start tracking"
      subtitle="Take control of your finances in minutes - no spreadsheets required."
      switchPrompt="Already have an account?"
      switchHref="/auth/login"
      switchCta="Sign in"
      actions={
        <>
          <AuthSubmit
            form={FORM_ID}
            pending={isPending}
            idleLabel="Create account"
            busyLabel="Creating account…"
          />
          <AuthDivider />
          <OAuthButtons onStart={() => setErrorMsg(null)} onError={showError} />
        </>
      }
    >
      <form className="auth-form" id={FORM_ID} action={handleSubmit} aria-label="Create account">
        <AuthError message={errorMsg} attempt={attempt} />

        <AuthField label="Full name" htmlFor="signup-name">
          <input
            className="field-input"
            id="signup-name"
            name="full_name"
            type="text"
            required
            autoComplete="name"
            placeholder="John Doe"
          />
        </AuthField>

        <AuthField label="Email address" htmlFor="signup-email">
          <input
            className="field-input"
            id="signup-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder="name@example.com"
          />
        </AuthField>

        <PasswordField
          id="signup-password"
          form={FORM_ID}
          label="Password"
          autoComplete="new-password"
          placeholder="Create a secure password"
          minLength={6}
          hint="Min 6 characters"
        />
      </form>
    </AuthShell>
  );
}
