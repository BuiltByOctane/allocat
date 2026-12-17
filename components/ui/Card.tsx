import { forwardRef, type HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Tighter padding for list-row cards. */
  compact?: boolean;
  /** "ink" (legacy dark card) now renders the v2 hero card. */
  tone?: "default" | "ink";
}

/** v2 glass card (`.card`, app/kit/ui.css). */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { compact, tone = "default", className = "", children, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={["card", tone === "ink" ? "card--hero" : "", compact ? "!p-3.5" : "", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
});
