"use client";

import { useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode } from "react";

/** Width of the revealed Delete button. */
const ACTION = 84;

/**
 * An iOS-style list row: swipe left to reveal Delete, swipe far to delete at
 * once, tap an open row to close it. Vertical scrolling is left to the browser
 * (touch-action: pan-y). The Delete button is reachable by keyboard too:
 * focusing it opens the row.
 */
export function SwipeRow({
  open,
  onOpenChange,
  onDelete,
  deleteLabel,
  className,
  style,
  onBlur,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  deleteLabel: string;
  className?: string;
  style?: CSSProperties;
  onBlur?: (e: FocusEvent<HTMLLIElement>) => void;
  children: ReactNode;
}) {
  const rowRef = useRef<HTMLLIElement>(null);
  const drag = useRef<{ x: number; y: number; base: number; axis: "x" | "y" | null } | null>(null);
  const liveRef = useRef<number | null>(null);
  const swallowClick = useRef(false);
  const [live, setLive] = useState<number | null>(null);

  const offset = live ?? (open ? -ACTION : 0);

  const setOffset = (value: number | null) => {
    liveRef.current = value;
    setLive(value);
  };

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, base: open ? -ACTION : 0, axis: null };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (d.axis === null) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      d.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (d.axis === "x") {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* pointer already gone: the drag still tracks moves on the row */
        }
        (document.activeElement as HTMLElement | null)?.blur?.();
      }
    }
    if (d.axis !== "x") return;
    const width = rowRef.current?.offsetWidth ?? 360;
    setOffset(Math.max(-width, Math.min(0, d.base + mx)));
  }

  function onPointerEnd() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.axis === null) {
      // A tap on an open row closes it instead of editing.
      if (open) {
        swallowClick.current = true;
        onOpenChange(false);
      }
      return;
    }
    if (d.axis !== "x") return;
    swallowClick.current = true;
    const final = liveRef.current ?? d.base;
    const width = rowRef.current?.offsetWidth ?? 360;
    setOffset(null);
    if (final < -width * 0.55) onDelete();
    else onOpenChange(final < -ACTION / 2);
  }

  return (
    <li ref={rowRef} className={`swipe-row${className ? ` ${className}` : ""}`} style={style} onBlur={onBlur}>
      <button
        type="button"
        className="swipe-row-action"
        aria-label={deleteLabel}
        style={{ width: Math.max(0, -offset), transition: live === null ? undefined : "none" }}
        onMouseDown={(e) => e.preventDefault()}
        onFocus={() => onOpenChange(true)}
        onClick={onDelete}
      >
        <span>Delete</span>
      </button>
      <div
        className="swipe-row-content"
        style={{ transform: `translate3d(${offset}px, 0, 0)`, transition: live === null ? undefined : "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {children}
      </div>
    </li>
  );
}
