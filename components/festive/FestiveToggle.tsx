"use client";

import { SwitchRow } from "@/components/profile/SwitchRow";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { setFestiveOff, useFestiveEnabled, useFestiveOff } from "@/lib/hooks/useFestive";
import { track } from "@/lib/analytics/client";

/** Profile → Preferences switch row (`<li>`). Hidden when the admin flag has decorations off. */
export function FestiveToggle() {
  const flagOn = useFestiveEnabled();
  const off = useFestiveOff();
  const haptic = useHaptic();
  if (!flagOn) return null;

  const enabled = !off;
  const toggle = (next: boolean) => {
    haptic.selection();
    setFestiveOff(!next);
    track("festive_toggled", { on: next });
  };

  return (
    <SwitchRow
      icon="solar:snowflake-bold"
      tone="teal"
      title="Festive decorations"
      subtitle="A snowy backdrop and a Santa hat"
      checked={enabled}
      onChange={toggle}
    />
  );
}
