import { formatPct, formatTimeSaved } from "@/lib/wrapped/format";
import type { WrappedStats } from "@/lib/wrapped/types";

export type SlideId =
  | "intro"
  | "planned"
  | "top_categories"
  | "on_plan"
  | "auto_logged"
  | "debt"
  | "goals"
  | "net_worth"
  | "reveal";

/** Story order; a slide is skipped when its stat is empty, so nobody sees a zero. */
export function buildSlides(s: WrappedStats): SlideId[] {
  const out: SlideId[] = ["intro"];
  if (s.plannedTotal > 0 && s.categoryCount > 0) out.push("planned");
  if (s.topCategories.length >= 2) out.push("top_categories");
  if (s.cyclesTotal > 0 && s.cyclesOnPlan > 0) out.push("on_plan");
  if (s.smsLogged > 0) out.push("auto_logged");
  if (s.debtClearedPct !== null && s.debtClearedPct > 0) out.push("debt");
  if (s.goalsReached > 0) out.push("goals");
  if (s.netWorthChangePct !== null && s.netWorthChangePct !== 0) out.push("net_worth");
  out.push("reveal");
  return out;
}

export interface CardStat {
  kind: "on_plan" | "debt" | "net_worth";
  value: string;
  label: string;
}

export type HeroBlock = { kind: "time" | "spends"; value: string; label: string } | null;

export interface CardBlocks {
  stats: CardStat[];
  hero: HeroBlock;
}

/**
 * What the public share card shows. Percentages and counts only — never an
 * amount — and never a loss or a 0%, because people post this.
 */
export function cardBlocks(s: WrappedStats): CardBlocks {
  const stats: CardStat[] = [];
  if (s.cyclesTotal > 0 && s.cyclesOnPlan > 0) {
    stats.push({
      kind: "on_plan",
      value: formatPct((s.cyclesOnPlan / s.cyclesTotal) * 100),
      label: "months on plan",
    });
  }
  if (s.debtClearedPct !== null && s.debtClearedPct > 0) {
    stats.push({ kind: "debt", value: formatPct(s.debtClearedPct), label: "debt cleared" });
  }
  if (s.netWorthChangePct !== null && s.netWorthChangePct > 0) {
    stats.push({ kind: "net_worth", value: formatPct(s.netWorthChangePct, true), label: "net worth" });
  }

  let hero: HeroBlock = null;
  const time = formatTimeSaved(s.smsLogged);
  if (time) {
    hero = { kind: "time", value: time, label: "saved by AlloCat auto-logging your spends" };
  } else if (s.spendsTracked > 0) {
    hero = {
      kind: "spends",
      value: `${s.spendsTracked} ${s.spendsTracked === 1 ? "spend" : "spends"}`,
      label: "tracked with AlloCat this year",
    };
  }
  return { stats, hero };
}
