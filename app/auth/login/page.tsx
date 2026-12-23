"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { login } from "@/lib/actions/auth";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { setPendingVerify } from "@/lib/auth/pendingVerify";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import {
  AuthShell,
  AuthField,
  AuthError,
  AuthSubmit,
  AuthDivider,
  PasswordField,
} from "@/components/auth/AuthShell";

const FORM_ID = "login-form";

export default function LoginPage() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const haptic = useHaptic();
  const router = useRouter();

  function showError(message: string) {
    setErrorMsg(message);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(formData: FormData) {
    haptic.light();
    setIsPending(true);
    setErrorMsg(null);
    const res = await login(formData);
    if (res && "error" in res) {
      haptic.error();
      showError(res.error);
      setIsPending(false);
    } else if (res && "verifyEmail" in res) {
      // Code emailed, nobody signed in yet: the code page takes over.
      setPendingVerify(res.verifyEmail, String(formData.get("password") ?? ""));
      router.push("/auth/verify");
    } else {
      haptic.success();
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Pick up right where you left off - your money, your way."
      switchPrompt="Don't have an account?"
      switchHref="/auth/signup"
      switchCta="Create account"
      actions={
        <>
          <AuthSubmit form={FORM_ID} pending={isPending} idleLabel="Sign in" busyLabel="Signing in…" />
          <AuthDivider />
          <OAuthButtons onStart={() => setErrorMsg(null)} onError={showError} />
        </>
      }
    >
      <form className="auth-form" id={FORM_ID} action={handleSubmit} aria-label="Sign in">
        <AuthError message={errorMsg} attempt={attempt} />

        <AuthField label="Email address" htmlFor="login-email" icon="solar:letter-linear">
          <input
            className="field-input"
            id="login-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder="Email"
          />
        </AuthField>

        <PasswordField
          id="login-password"
          form={FORM_ID}
          label="Password"
          autoComplete="current-password"
          placeholder="Password"
        />
      </form>
    </AuthShell>
  );
}
