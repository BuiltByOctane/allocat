"use client";

/**
 * Shared pieces for the Wealth panels and their detail pages (asset, debt,
 * goal, lent): overflow menu with a two-tap delete, locale-aware amount field,
 * hero figure that shrinks for long amounts, skeleton and not-found states.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Empty, NavBar, Page } from "@/components/kit";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { formatAmountInput } from "@/lib/budget/amountInput";
import { fitFontSize } from "@/lib/utils/fitText";

export type MenuEntry = {
  label: string;
  icon: SolarIconName;
  onSelect: () => void;
  /** Destructive: first tap asks "Confirm delete", second runs onSelect. */
  danger?: boolean;
  hidden?: boolean;
};

/** Glass "…" menu for a detail page nav bar (allocat-design detail-screen). */
export function DetailMenu({ label, items }: { label: string; items: MenuEntry[] }) {
  const haptic = useHaptic();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setConfirming(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          haptic.light();
          setOpen((o) => !o);
          setConfirming(false);
        }}
      >
        <Icon name="solar:menu-dots-circle-linear" />
      </button>
      <div className="menu" role="menu" hidden={!open}>
        {items
          .filter((it) => !it.hidden)
          .map((it) =>
            it.danger ? (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                className={`menu-item menu-item--danger${confirming ? " is-confirming" : ""}`}
                onClick={() => {
                  if (!confirming) {
                    haptic.heavy();
                    setConfirming(true);
                    return;
                  }
                  close();
                  it.onSelect();
                }}
              >
                <span>{confirming ? "Confirm delete" : it.label}</span>
                <Icon name={it.icon} />
              </button>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  close();
                  it.onSelect();
                }}
              >
                <span>{it.label}</span>
                <Icon name={it.icon} />
              </button>
            ),
          )}
      </div>
    </div>
  );
}

/** `.field` with the currency symbol; groups digits in the user's locale. */
export function AmountField({
  label,
  value,
  onChange,
  hint,
  optional,
  autoFocus,
  id,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  hint?: ReactNode;
  optional?: boolean;
  autoFocus?: boolean;
  id?: string;
}) {
  const { def } = useCurrency();
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {optional ? <span>Optional</span> : null}
      </span>
      <span className="field-amount">
        <CurrencySymbol className="field-amount-symbol" />
        <input
          id={id}
          className="field-input"
          inputMode="decimal"
          placeholder="0"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(formatAmountInput(e.target.value, def.locale))}
        />
      </span>
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

/** Hero money figure that steps down in size for long amounts. */
export function HeroFigure({ text, className }: { text: string; className?: string }) {
  return (
    <p className={`figure wealth-figure${className ? ` ${className}` : ""}`} style={{ fontSize: fitFontSize(text, 44, 22, 9) }}>
      {text}
    </p>
  );
}

/** "15 Jan" and "2 Dec · 10:00 AM" in the user's currency locale. */
export function useWealthDates() {
  const { def } = useCurrency();
  const locale = def.locale;
  return {
    day: (d: Date) => d.toLocaleDateString(locale, { day: "numeric", month: "short" }),
    longDay: (d: Date) => d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }),
    stamp: (d: Date) =>
      `${d.toLocaleDateString(locale, { day: "numeric", month: "short" })} · ${d.toLocaleTimeString(locale, {
        hour: "numeric",
        minute: "2-digit",
      })}`,
  };
}

/** Loading frame for a detail page. */
export function DetailSkeleton({ backHref }: { backHref: string }) {
  return (
    <Page className="wealth-detail wealth-skeleton">
      <NavBar backHref={backHref} />
      <div className="page-head" aria-hidden>
        <span className="skel" style={{ width: 180, height: 34 }} />
      </div>
      <section className="section" aria-busy="true" aria-label="Loading">
        <span className="skel" style={{ height: 170, borderRadius: 24 }} />
      </section>
      <section className="section">
        <span className="skel" style={{ height: 160, borderRadius: 20 }} />
      </section>
    </Page>
  );
}

export function DetailNotFound({
  backHref,
  icon,
  title,
  backLabel,
}: {
  backHref: string;
  icon: SolarIconName;
  title: string;
  backLabel: string;
}) {
  return (
    <Page className="wealth-detail">
      <NavBar backHref={backHref} />
      <section className="section">
        <Empty
          icon={icon}
          title={title}
          text="It may have been deleted, or it belongs to another account."
          action={{ label: backLabel, href: backHref }}
        />
      </section>
    </Page>
  );
}

/** Loading skeleton for a Wealth panel (hero card + a list). */
export function PanelSkeleton() {
  return (
    <div className="wealth-skeleton" aria-busy="true" aria-label="Loading">
      <span className="skel" style={{ height: 190, borderRadius: 24 }} />
      <span className="skel" style={{ height: 96, borderRadius: 20, marginTop: 12 }} />
      <span className="skel" style={{ height: 220, borderRadius: 20, marginTop: 28 }} />
    </div>
  );
}
