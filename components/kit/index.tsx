"use client";

/**
 * React layer over the v2 kit classes (app/kit/ui.css, documented in
 * allocat-design/KIT.md). Screens may use these or the raw class names - both
 * render the same markup. Keep these thin: markup + class names, no data logic.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Drawer } from "vaul";
import type { ReactNode, CSSProperties } from "react";
import { Icon, type SolarIconName } from "@/components/ui/Icon";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ---------- Page frame ---------- */

export function Page({ tabbed, className, children }: { tabbed?: boolean; className?: string; children: ReactNode }) {
  return <div className={cx("page", tabbed && "page--tabbed", className)}>{children}</div>;
}

export function PageHead({
  title,
  subtitle,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("page-head", className)}>
      <div className="page-head-text">
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-head-actions">{actions}</div> : null}
    </header>
  );
}

/** Sub-page nav bar: back button, optional centred title, trailing action. */
export function NavBar({
  back = true,
  backHref,
  title,
  action,
}: {
  back?: boolean;
  /** Where Back goes when there is no history (deep link). */
  backHref?: string;
  title?: ReactNode;
  action?: ReactNode;
}) {
  const router = useRouter();
  const onBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(backHref ?? "/dashboard");
  };
  return (
    <header className="nav">
      {back ? (
        <button type="button" className="nav-back" onClick={onBack}>
          <Icon name="solar:alt-arrow-left-linear" />
          <span>Back</span>
        </button>
      ) : null}
      {title ? <span className="nav-title">{title}</span> : <span className="nav-spacer" />}
      {action ?? (title ? <span style={{ width: 64 }} aria-hidden /> : null)}
    </header>
  );
}

export function NavAction({
  children,
  bold,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { bold?: boolean }) {
  return (
    <button type="button" className={cx("nav-action", bold && "nav-action--bold")} {...props}>
      {children}
    </button>
  );
}

/* ---------- Sections ---------- */

export function Section({ className, children, id }: { className?: string; children: ReactNode; id?: string }) {
  return (
    <section className={cx("section", className)} id={id}>
      {children}
    </section>
  );
}

export function SectionHead({
  title,
  link,
  meta,
  danger,
}: {
  title: ReactNode;
  link?: { label: string; href?: string; onClick?: () => void };
  meta?: ReactNode;
  danger?: boolean;
}) {
  return (
    <div className="section-head">
      <h2 className="section-title">{title}</h2>
      {meta ? <span className={cx("section-meta", danger && "section-meta--danger")}>{meta}</span> : null}
      {link ? (
        link.href ? (
          <Link className="section-link" href={link.href}>
            {link.label}
          </Link>
        ) : (
          <button type="button" className="section-link" onClick={link.onClick}>
            {link.label}
          </button>
        )
      ) : null}
    </div>
  );
}

/** Settings-style caption above a grouped list, with optional trailing meta. */
export function Caption({ children, meta, danger }: { children: ReactNode; meta?: ReactNode; danger?: boolean }) {
  if (meta == null) return <h2 className="section-caption">{children}</h2>;
  return (
    <div className="section-head section-head--caption">
      <h2 className="section-caption">{children}</h2>
      <span className={cx("section-meta", danger && "section-meta--danger")}>{meta}</span>
    </div>
  );
}

/* ---------- Lists ---------- */

export function List({ flush, className, children }: { flush?: boolean; className?: string; children: ReactNode }) {
  return <ul className={cx("list", flush && "list--flush", className)}>{children}</ul>;
}

export type RowTone =
  | "blue" | "gray" | "green" | "indigo" | "mint" | "orange" | "pink" | "purple" | "red" | "teal" | "yellow";

type RowProps = {
  icon?: SolarIconName;
  /** Solid iOS tile colour (settings rows). */
  tone?: RowTone;
  /** Tinted content tile colour (any CSS colour) - budget items, transactions. */
  tint?: string;
  /** Custom leading node instead of an icon tile (avatar, emoji). */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  strong?: boolean;
  value?: ReactNode;
  amount?: ReactNode;
  trail?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  wrap?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
};

/** One `li > .row`. Renders a Link, button or div depending on href/onClick. */
export function Row({
  icon,
  tone,
  tint,
  leading,
  title,
  subtitle,
  strong,
  value,
  amount,
  trail,
  chevron,
  danger,
  wrap,
  href,
  onClick,
  className,
  style,
}: RowProps) {
  const body = (
    <>
      {leading ??
        (icon ? (
          <span
            className={cx("row-icon", tint ? "row-icon--tint" : tone ? `tone-${tone}` : null)}
            style={tint ? ({ "--row-color": tint } as CSSProperties) : undefined}
          >
            <Icon name={icon} />
          </span>
        ) : null)}
      <span className="row-body">
        <span className={cx("row-title", strong && "row-title--strong")}>{title}</span>
        {subtitle ? <span className="row-subtitle">{subtitle}</span> : null}
      </span>
      {value != null ? <span className="row-value">{value}</span> : null}
      {amount != null ? <span className="row-amount">{amount}</span> : null}
      {trail}
      {chevron ? <Icon name="solar:alt-arrow-right-linear" className="row-chevron" /> : null}
    </>
  );
  const cls = cx("row", danger && "row--danger", wrap && "row--wrap", className);
  return (
    <li>
      {href ? (
        <Link href={href} className={cls} style={style}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" className={cls} style={style} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={cls} style={style}>
          {body}
        </div>
      )}
    </li>
  );
}

/* ---------- Controls ---------- */

export function IconBtn({
  icon,
  label,
  size,
  plain,
  href,
  badge,
  className,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: SolarIconName;
  label: string;
  size?: "sm";
  plain?: boolean;
  href?: string;
  badge?: boolean;
}) {
  const cls = cx("icon-btn", size === "sm" && "icon-btn--sm", plain && "icon-btn--plain", className);
  const inner = (
    <>
      <Icon name={icon} />
      {badge ? <span className="badge-dot" /> : null}
    </>
  );
  if (href)
    return (
      <Link href={href} className={cls} aria-label={label}>
        {inner}
      </Link>
    );
  return (
    <button type="button" className={cls} aria-label={label} {...props}>
      {inner}
    </button>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      className="switch"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      className={cx("segmented", className)}
      role="tablist"
      aria-label={label}
      style={{ "--option-count": options.length, "--selected-index": index } as CSSProperties}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          className="segmented-option"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ChipFilters<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="chip-row" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="chip-filter"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Display ---------- */

/** Fill fraction 0–1 (clamped). `color` tints the fill. */
export function Meter({ value, large, color, label }: { value: number; large?: boolean; color?: string; label?: string }) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <div
      className={cx("meter", large && "meter--lg")}
      role={label ? "meter" : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(pct) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
    >
      <span style={{ width: `${pct}%`, ...(color ? { background: color } : {}) }} />
    </div>
  );
}

export function StatTiles({ items }: { items: { label: ReactNode; value: ReactNode; className?: string }[] }) {
  return (
    <ul className="stat-tiles">
      {items.map((it, i) => (
        <li className={cx("stat-tile", it.className)} key={i}>
          <span className="stat-label">{it.label}</span>
          <span className="stat-value">{it.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: SolarIconName;
  title: ReactNode;
  text?: ReactNode;
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} />
      </span>
      <p className="empty-title">{title}</p>
      {text ? <p className="empty-text">{text}</p> : null}
      {action ? (
        action.href ? (
          <Link href={action.href} className="btn btn--tinted btn--sm">
            {action.label}
          </Link>
        ) : (
          <button type="button" className="btn btn--tinted btn--sm" onClick={action.onClick}>
            {action.label}
          </button>
        )
      ) : null}
    </div>
  );
}

export function Callout({
  tone,
  icon,
  children,
}: {
  tone?: "warning" | "danger";
  icon?: SolarIconName;
  children: ReactNode;
}) {
  return (
    <p className={cx("callout", tone && `callout--${tone}`)} role={tone ? "status" : undefined}>
      {icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </p>
  );
}

/* ---------- Sheet (vaul) ---------- */

/** The tick in a sheet header. `form` is the id of the form it submits. */
export interface SheetSave {
  form: string;
  /** Read out for the icon-only button, e.g. "Save goal". */
  label?: string;
  busy?: boolean;
  disabled?: boolean;
}

/**
 * Sheet header: centred title with close on the right. When the sheet saves a
 * form from the header (`save`), the tick takes the right and close moves left.
 * Must sit inside a vaul Drawer.Content.
 */
export function SheetHead({ title, save }: { title: ReactNode; save?: SheetSave }) {
  const close = (
    <Drawer.Close className="icon-btn icon-btn--plain" aria-label="Close">
      <Icon name="solar:close-linear" />
    </Drawer.Close>
  );
  return (
    <div className="sheet-header">
      {save ? close : null}
      <Drawer.Title className="sheet-title">{title}</Drawer.Title>
      {save ? (
        <button
          type="submit"
          form={save.form}
          className="icon-btn sheet-ok"
          aria-label={save.label ?? "Save"}
          aria-busy={save.busy || undefined}
          disabled={save.disabled || save.busy}
        >
          <Icon name="solar:check-linear" />
        </button>
      ) : (
        close
      )}
    </div>
  );
}

/**
 * v2 floating glass sheet on vaul. Header: see SheetHead. With `save`, give the
 * form the matching id and `className="sheet-fill"` so the header stays put.
 * `actions` render in `.sheet-actions` at the bottom. Keyboard: the sheet lifts
 * by --keyboard-inset (components/pwa/KeyboardInset.tsx), see app/kit/shell.css.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  actions,
  children,
  className,
  dismissible = true,
  nested,
  save,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  dismissible?: boolean;
  nested?: boolean;
  save?: SheetSave;
}) {
  const Root = nested ? Drawer.NestedRoot : Drawer.Root;
  return (
    <Root open={open} onOpenChange={onOpenChange} repositionInputs={false} dismissible={dismissible}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content className={cx("sheet", className)} aria-describedby={undefined}>
          <div className="sheet-handle" aria-hidden />
          {title ? (
            <SheetHead title={title} save={save} />
          ) : (
            <Drawer.Title className="visually-hidden">Sheet</Drawer.Title>
          )}
          {description ? <Drawer.Description className="sheet-text">{description}</Drawer.Description> : null}
          {children}
          {actions ? <div className="sheet-actions">{actions}</div> : null}
        </Drawer.Content>
      </Drawer.Portal>
    </Root>
  );
}
