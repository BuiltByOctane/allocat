import Link from "next/link";
import { Icon, type SolarIconName } from "./Icon";

interface Action {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface EmptyStateProps {
  icon: SolarIconName;
  title: string;
  description?: string;
  action?: Action;
  secondaryAction?: Action;
  className?: string;
}

function ActionButton({ action, className }: { action: Action; className: string }) {
  if (action.href) {
    return (
      <Link href={action.href} className={className}>
        {action.label}
      </Link>
    );
  }
  return (
    <button type="button" className={className} onClick={action.onClick}>
      {action.label}
    </button>
  );
}

/**
 * Kit `.empty` block (glass, icon, title, text, tinted action). Works in server
 * components as long as actions use `href` (no `onClick`). Client screens can
 * also use `Empty` from components/kit.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className = "",
}: EmptyStateProps) {
  return (
    <div className={`empty ${className}`}>
      <span className="empty-icon">
        <Icon name={icon} />
      </span>
      <p className="empty-title">{title}</p>
      {description && <p className="empty-text">{description}</p>}
      {(action || secondaryAction) && (
        <div className="empty-actions">
          {action && <ActionButton action={action} className="btn btn--tinted btn--sm" />}
          {secondaryAction && <ActionButton action={secondaryAction} className="btn btn--plain btn--sm" />}
        </div>
      )}
    </div>
  );
}
