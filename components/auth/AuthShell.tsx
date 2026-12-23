"use client";

import Link from "next/link";
import { BrandMark } from "@/components/brand/Brand";
import { useState, type ReactNode } from "react";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";

interface AuthShellProps {
  title: string;
  subtitle: string;
  /** The form (fields + error callout). */
  children: ReactNode;
  /** Primary submit, divider and OAuth button. */
  actions: ReactNode;
  /** Switch line, e.g. "Don't have an account? Create account". */
  switchPrompt: string;
  switchHref: string;
  switchCta: string;
}

/**
 * v2 sign-in / sign-up scaffold, laid out like a native iOS sign-in screen: the
 * app icon and a large left-aligned title at the top, the fields as one inset
 * grouped card, and the actions pinned to the bottom (thumb reach) in normal
 * flow, so the keyboard never covers a focused field. Same phone-width layout
 * on every screen size.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  actions,
  switchPrompt,
  switchHref,
  switchCta,
}: AuthShellProps) {
  return (
    <main className="page auth">
      <header className="auth-head">
        <span className="auth-app-icon">
          <BrandMark />
        </span>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </header>

      {children}

      <div className="auth-actions">
        <div className="btn-stack">{actions}</div>

        <p className="auth-switch">
          <span>{switchPrompt}</span> <Link href={switchHref}>{switchCta}</Link>
        </p>
        <p className="auth-legal">
          By continuing, you agree to AlloCat&apos;s{" "}
          <Link href="/legal/terms">Terms of Service</Link> and{" "}
          <Link href="/legal/privacy-policy">Privacy Policy</Link>.
        </p>
      </div>
    </main>
  );
}

/** One row of the grouped sign-in card: leading icon + input (label kept for screen readers). */
export function AuthField({
  label,
  htmlFor,
  icon,
  children,
}: {
  label: string;
  htmlFor: string;
  icon: SolarIconName;
  children: ReactNode;
}) {
  return (
    <div className="field auth-row">
      <label className="visually-hidden" htmlFor={htmlFor}>
        {label}
      </label>
      <Icon name={icon} className="auth-row-icon" />
      {children}
    </div>
  );
}

/** Password input with the show/hide accessory. */
export function PasswordField({
  id,
  form,
  label,
  autoComplete,
  placeholder,
  minLength,
  hint,
}: {
  id: string;
  form: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  placeholder: string;
  minLength?: number;
  hint?: string;
}) {
  const [show, setShow] = useState(false);
  const haptic = useHaptic();
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <>
      <AuthField
        label={label}
        htmlFor={id}
        icon="solar:lock-keyhole-minimalistic-linear"
      >
        <div className="field-affix">
          <input
            className="field-input"
            id={id}
            form={form}
            name="password"
            type={show ? "text" : "password"}
            required
            minLength={minLength}
            aria-describedby={hintId}
            autoComplete={autoComplete}
            placeholder={placeholder}
          />
          <button
            className="field-accessory"
            type="button"
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            onClick={() => {
              haptic.light();
              setShow((s) => !s);
            }}
          >
            {show ? (
              <Icon name="solar:eye-closed-linear" />
            ) : (
              <Icon name="solar:eye-linear" />
            )}
          </button>
        </div>
      </AuthField>
      {hint ? (
        <p className="field-hint auth-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </>
  );
}

/** Failed-auth callout. Pass a changing `attempt` key so a repeat failure shakes again. */
export function AuthError({
  message,
  attempt,
}: {
  message: string | null;
  attempt: number;
}) {
  if (!message) return null;
  return (
    <p
      key={attempt}
      className="callout callout--danger auth-error"
      role="alert"
    >
      <Icon name="solar:danger-circle-bold" />
      <span>{message}</span>
    </p>
  );
}

/** Primary submit with the kit busy state (spinner + busy label). */
export function AuthSubmit({
  form,
  pending,
  idleLabel,
  busyLabel,
}: {
  form: string;
  pending: boolean;
  idleLabel: string;
  busyLabel: string;
}) {
  return (
    <button
      className="btn btn--primary"
      type="submit"
      form={form}
      disabled={pending}
      aria-busy={pending}
    >
      <span className="spinner" aria-hidden="true" />
      <span>{pending ? busyLabel : idleLabel}</span>
    </button>
  );
}

export function AuthDivider() {
  return (
    <p className="auth-divider">
      <span>or continue with</span>
    </p>
  );
}

export default AuthShell;
