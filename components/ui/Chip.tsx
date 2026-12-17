import type { ReactNode } from "react";

type ChipTone = "lime" | "good" | "neutral" | "neg" | "onDark" | "brand" | "warning";

// Legacy tone names → v2 kit chips (app/kit/ui.css).
const TONES: Record<ChipTone, string> = {
  lime: "chip--brand",
  brand: "chip--brand",
  good: "chip--positive",
  neutral: "chip--neutral",
  neg: "chip--danger",
  warning: "chip--warning",
  onDark: "chip--neutral",
};

/** Small status/label pill. */
export function Chip({
  children,
  tone = "good",
  className = "",
}: {
  children: ReactNode;
  tone?: ChipTone;
  className?: string;
}) {
  return <span className={`chip ${TONES[tone]} ${className}`}>{children}</span>;
}
