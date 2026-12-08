"use client";

import { Snowflake } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { setFestiveOff, useFestiveEnabled, useFestiveOff } from "@/lib/hooks/useFestive";
import { track } from "@/lib/analytics/client";

/** Profile → Preferences switch. Hidden when the admin flag has decorations off. */
export function FestiveToggle() {
  const flagOn = useFestiveEnabled();
  const off = useFestiveOff();
  const haptic = useHaptic();
  if (!flagOn) return null;

  const enabled = !off;
  const toggle = () => {
    haptic.selection();
    setFestiveOff(enabled);
    track("festive_toggled", { on: !enabled });
  };

  return (
    <Card compact className="flex items-center gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-tile text-muted-foreground">
        <Snowflake size={18} strokeWidth={1.7} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13.5px] font-bold text-foreground">Festive decorations</div>
        <div className="text-[10.5px] font-medium text-muted-foreground mt-0.5">
          Emerald & gold theme, wreath, snow and a Santa hat
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Festive decorations"
        onClick={toggle}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
          enabled ? "bg-foreground" : "bg-border"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-card shadow transition-transform ${
            enabled ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </Card>
  );
}
