"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { IconBtn } from "@/components/kit";

type AddAction = { label: string; onAdd: () => void } | null;
const Ctx = createContext<{ action: AddAction; set: (a: AddAction) => void } | null>(null);

/** Lets the active Wealth panel own the "+" button in the shared page head. */
export function WealthAddProvider({ children }: { children: ReactNode }) {
  const [action, set] = useState<AddAction>(null);
  return <Ctx.Provider value={{ action, set }}>{children}</Ctx.Provider>;
}

export function WealthAddSlot() {
  const ctx = useContext(Ctx);
  if (!ctx?.action) return null;
  return <IconBtn id="wealth-add" icon="solar:add-linear" label={ctx.action.label} onClick={ctx.action.onAdd} />;
}

/** Call from a panel: registers its add action while mounted. No-op outside Wealth. */
export function useWealthAdd(label: string, onAdd: () => void) {
  const ctx = useContext(Ctx);
  const set = ctx?.set;
  // Latest handler via ref, so an inline onAdd doesn't re-register every render.
  const onAddRef = useRef(onAdd);
  useEffect(() => {
    onAddRef.current = onAdd;
  });
  useEffect(() => {
    if (!set) return;
    set({ label, onAdd: () => onAddRef.current() });
    return () => set(null);
  }, [set, label]);
  return Boolean(ctx);
}
