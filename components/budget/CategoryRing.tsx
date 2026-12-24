import type { CSSProperties, ReactNode } from "react";
import type { RowTone } from "@/components/kit";
import { fixedCategory } from "@/lib/budget/fixedCategories";
import { catVar, type CatKey } from "@/lib/theme/dataViz";

/** Tile colours by category position (kit tone palette) - Home and Budget agree. */
export const CATEGORY_TONES: RowTone[] = ["blue", "pink", "green", "orange", "purple", "teal", "indigo", "mint", "yellow", "red"];

/** A fixed category's own tone; other (legacy) categories by position. */
export function categoryTone(index: number, name?: string | null): RowTone {
  return fixedCategory(name)?.tone ?? CATEGORY_TONES[index % CATEGORY_TONES.length];
}

/** `--row-color` for a category: a fixed category's tone, else its chosen colour, else the kit tone by position. */
export function categoryPaint(
  name: string,
  color: string | null | undefined,
  index: number,
): { className: string; style?: CSSProperties } {
  if (color && !fixedCategory(name)) return { className: "", style: { "--row-color": catVar(color as CatKey) } as CSSProperties };
  return { className: `tone-${categoryTone(index, name)}` };
}

/**
 * Squircle ring around a category tile (styles: .cat-ring in home.css).
 * `leftShare` 0..1 is how much of the plan is left; `over` paints a full red
 * ring (the parent sets `.is-over`). Colour comes from `--row-color`.
 */
export function CategoryRing({
  leftShare,
  over,
  className,
  children,
}: {
  leftShare: number;
  over: boolean;
  className?: string;
  children: ReactNode;
}) {
  const pct = Math.min(100, Math.max(0, leftShare * 100));
  const offset = over ? 0 : Math.round((100 - pct) * 10) / 10;
  return (
    <span className={className ? `cat-ring ${className}` : "cat-ring"}>
      <svg className="cat-ring-svg" viewBox="0 0 60 60" aria-hidden="true">
        <rect className="cat-ring-track" x="2.5" y="2.5" width="55" height="55" rx="19" pathLength="100" />
        {(over || pct > 0) && (
          <rect
            className="cat-ring-fill"
            x="2.5"
            y="2.5"
            width="55"
            height="55"
            rx="19"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={offset}
          />
        )}
      </svg>
      {children}
    </span>
  );
}
