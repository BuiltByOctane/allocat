"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { resendSignupCode, verifySignupCode } from "@/lib/actions/auth";
import { normalizeCode } from "@/lib/auth/email";
import {
  clearPendingVerify,
  getPendingPassword,
  getPendingVerifyEmail,
} from "@/lib/auth/pendingVerify";
import { useHaptic } from "@/lib/hooks/useHaptic";
import {
  AuthShell,
  AuthField,
  AuthError,
  AuthSubmit,
  PasswordField,
} from "@/components/auth/AuthShell";

const FORM_ID = "verify-form";
/** Supabase's default gap between two signup emails to one address. */
const RESEND_COOLDOWN_S = 60;
/** Email OTP length is set in Supabase (6–10); accept the whole range. */
const MAX_CODE = 10;

/**
 * "Enter the code we emailed": the last step of email signup.
 *
 * The code proves the address is real, signs the user in and saves the password
 * they chose. Reached from signup, and from login when the address was never
 * confirmed. The password is held in memory, so a reload asks for it again.
 */
export default function VerifyEmailPage() {
  const router = useRouter();
  const haptic = useHaptic();
  const [email, setEmail] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [code, setCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_S);

  useEffect(() => {
    const pending = getPendingVerifyEmail();
    if (!pending) {
      router.replace("/auth/signup");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from sessionStorage after mount
    setEmail(pending);
    setNeedsPassword(!getPendingPassword());
  }, [router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function showError(message: string) {
    setErrorMsg(message);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(formData: FormData) {
    haptic.light();
    setIsPending(true);
    setErrorMsg(null);
    setNotice(null);
    const password = getPendingPassword();
    if (password) formData.set("password", password);
    const res = await verifySignupCode(formData);
    if (res && "error" in res) {
      haptic.error();
      showError(res.error);
      setIsPending(false);
    } else {
      // Success redirects to onboarding on the server.
      haptic.success();
      clearPendingVerify();
    }
  }

  async function handleResend() {
    if (cooldown > 0 || !email) return;
    haptic.light();
    setErrorMsg(null);
    setNotice(null);
    setCooldown(RESEND_COOLDOWN_S);
    const res = await resendSignupCode(email);
    if ("error" in res) {
      haptic.error();
      showError(res.error);
    } else {
      setNotice("New code sent. Check your inbox and spam folder.");
    }
  }

  if (!email) return null;

  return (
    <AuthShell
      title="Check your inbox"
      subtitle={`We sent a code to ${email}. Enter it below to finish creating your account.`}
      switchPrompt="Wrong email address?"
      switchHref="/auth/signup"
      switchCta="Sign up again"
      actions={
        <>
          <AuthSubmit
            form={FORM_ID}
            pending={isPending}
            idleLabel="Verify and continue"
            busyLabel="Verifying…"
          />
          <button
            type="button"
            className="btn btn--plain"
            onClick={handleResend}
            disabled={cooldown > 0}
          >
            {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
          </button>
        </>
      }
    >
      <form className="auth-form" id={FORM_ID} action={handleSubmit} aria-label="Verify email">
        <AuthError message={errorMsg} attempt={attempt} />
        {notice && (
          <p className="callout" role="status">
            <span>{notice}</span>
          </p>
        )}

        <input type="hidden" name="email" value={email} />
        <AuthField label="Verification code" htmlFor="verify-code" icon="solar:letter-linear">
          <input
            className="field-input"
            id="verify-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            required
            autoFocus
            maxLength={MAX_CODE}
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, MAX_CODE))}
            placeholder="6-digit code"
          />
        </AuthField>
        {needsPassword && (
          <PasswordField
            id="verify-password"
            form={FORM_ID}
            label="Password"
            autoComplete="new-password"
            placeholder="Password"
            minLength={6}
            hint="Choose your password. At least 6 characters."
          />
        )}
        <p className="page-subtitle">Can&apos;t find it? Check spam, or wait a minute and send a new code.</p>
      </form>
    </AuthShell>
  );
}
