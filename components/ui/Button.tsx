"use client";

import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export type ButtonVariant =
  | "primary"
  | "lime"
  | "secondary"
  | "ghost"
  | "outline"
  | "dashed"
  | "danger"
  | "link";
export type ButtonSize = "sm" | "md" | "lg";

// Maps the legacy variant names onto the v2 kit buttons (app/kit/ui.css).
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "btn--primary",
  lime: "btn--primary",
  secondary: "btn--gray",
  ghost: "btn--plain",
  outline: "btn--glass",
  dashed: "btn--plain border-[1.5px] border-dashed border-[var(--separator)]",
  danger: "btn--danger-tinted",
  link: "btn--plain !min-h-0 !p-0 underline underline-offset-4",
};

function buttonClasses(
  variant: ButtonVariant,
  size: ButtonSize,
  block?: boolean,
  className?: string,
) {
  return [
    "btn",
    VARIANTS[variant],
    size === "sm" ? "btn--sm" : "",
    block ? "w-full" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonAsButton = BaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof BaseProps> & {
    href?: undefined;
  };

type ButtonAsLink = BaseProps & {
  href: string;
  prefetch?: boolean;
};

export type ButtonProps = ButtonAsButton | ButtonAsLink;

const Spinner = () => (
  <svg className="ic spinner animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity="0.25" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  props,
  ref,
) {
  const {
    variant = "primary",
    size = "md",
    block,
    loading,
    className,
    children,
  } = props;
  const classes = buttonClasses(variant, size, block, className);

  if ("href" in props && props.href !== undefined) {
    return (
      <Link href={props.href} prefetch={props.prefetch} className={classes}>
        {loading && <Spinner />}
        {children}
      </Link>
    );
  }

  const {
    href: _href,
    variant: _variant,
    size: _size,
    block: _block,
    loading: _loading,
    className: _className,
    children: _children,
    ...rest
  } = props as ButtonAsButton;
  void _href;
  void _variant;
  void _size;
  void _block;
  void _loading;
  void _className;
  void _children;
  return (
    <button
      ref={ref}
      className={classes}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
});

export { buttonClasses };
