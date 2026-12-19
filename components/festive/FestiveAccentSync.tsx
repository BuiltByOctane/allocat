"use client";

import { useEffect } from "react";
import { useAppFlags } from "@/lib/hooks/useAppFlags";
import { useFestiveOff } from "@/lib/hooks/useFestive";
import { FESTIVE_ATTR } from "@/lib/festive/constants";

/**
 * Keeps `html[data-festive]` (the festive red tab/sidebar highlight in
 * app/kit/shell.css) in step with the admin flag and
 * the user's Profile switch. The attribute is set before first paint by the
 * inline script in app/layout.tsx, so this only ever REMOVES it when the flag
 * is off or the user opted out (or re-adds it when they opt back in). It reads
 * the flag directly - not useFestive(), whose first client render is false -
 * so it never strips and re-adds the attribute during hydration (no flash).
 */
export function FestiveAccentSync() {
  const flags = useAppFlags();
  const off = useFestiveOff();
  const on = flags.festive_enabled && !off;

  useEffect(() => {
    const el = document.documentElement;
    if (on) el.dataset[FESTIVE_ATTR] = "";
    else delete el.dataset[FESTIVE_ATTR];
  }, [on]);

  return null;
}
