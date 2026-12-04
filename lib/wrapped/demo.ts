import { parseStats } from "@/lib/wrapped/format";
import type { WrappedPayload } from "@/lib/wrapped/payload";
import { pickPersona } from "@/lib/wrapped/persona";
import { buildSlides, cardBlocks } from "@/lib/wrapped/slides";

/** Sample years for the dev-only preview page (app/dev/wrapped). Never used in production. */
const VARIANTS = {
  full: {
    cycles_total: 12, cycles_on_plan: 10, best_run_start: "2026-03-01", best_run_end: "2026-08-01", best_run_len: 6,
    planned_total: 1250000, category_count: 9,
    top_categories: [{ name: "Rent", planned: 360000 }, { name: "Groceries", planned: 120000 }, { name: "Investments", planned: 240000 }],
    sms_logged: 206, spends_tracked: 300, debt_paid_2026: 380, debt_owed_base: 1000, goals_reached: 2,
    nw_base: 1000, nw_last: 1210, nw_span_days: 200, joined_at: "2026-01-10T00:00:00Z", currency: "INR",
  },
  manual: {
    cycles_total: 5, cycles_on_plan: 3, planned_total: 4200, category_count: 6,
    top_categories: [{ name: "Food", planned: 1500 }], sms_logged: 0, spends_tracked: 312,
    debt_paid_2026: 600, debt_owed_base: 1000, joined_at: "2026-06-01T00:00:00Z", currency: "USD",
  },
  fresh: { joined_at: "2026-12-01T00:00:00Z", currency: "EUR" },
} as const;

export type DemoVariant = keyof typeof VARIANTS;

export function demoPayload(variant: DemoVariant, now = new Date("2026-12-20T10:00:00Z")): WrappedPayload {
  const stats = parseStats(VARIANTS[variant]);
  return {
    stats,
    persona: pickPersona(stats, now),
    slides: buildSlides(stats),
    card: cardBlocks(stats),
    shareUrl: "/wrapped/layers/card.png",
    canPreview: true,
  };
}
