"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";

interface AuthShellProps {
  /** Chip above the title (e.g. "Sign in"). */
  eyebrow: string;
  eyebrowIcon: SolarIconName;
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
 * v2 sign-in / sign-up scaffold (allocat-design/login.html, auth.css): app icon,
 * chip and large title on the plain screen background, grouped fields, and the
 * actions pinned to the bottom of the viewport in normal flow (so the native
 * keyboard never covers a focused field). Centred column on desktop.
 */
export function AuthShell({
  eyebrow,
  eyebrowIcon,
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
        <span className="app-icon">
          <BrandMark />
        </span>
        <span className="chip auth-chip">
          <Icon name={eyebrowIcon} />
          {eyebrow}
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
          By continuing, you agree to AlloCat&apos;s <Link href="/legal/privacy-policy">Privacy Policy</Link>.
        </p>
      </div>
    </main>
  );
}

/** Kit field: label above a grouped input. */
export function AuthField({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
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
    <AuthField label={label} htmlFor={id}>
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
          {show ? <Icon name="solar:eye-closed-linear" /> : <Icon name="solar:eye-linear" />}
        </button>
      </div>
      {hint ? (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </AuthField>
  );
}

/** Failed-auth callout. Pass a changing `attempt` key so a repeat failure shakes again. */
export function AuthError({ message, attempt }: { message: string | null; attempt: number }) {
  if (!message) return null;
  return (
    <p key={attempt} className="callout callout--danger auth-error" role="alert">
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
    <button className="btn btn--primary" type="submit" form={form} disabled={pending} aria-busy={pending}>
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
