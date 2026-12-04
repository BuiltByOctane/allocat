import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderCard } from "./render";

const NOW = new Date("2026-12-20T10:00:00Z");
const FULL = {
  cycles_total: 12, cycles_on_plan: 10, planned_total: 1000, category_count: 5,
  sms_logged: 206, spends_tracked: 300, debt_paid_2026: 380, debt_owed_base: 1000,
  goals_reached: 1, nw_base: 1000, nw_last: 1210, nw_span_days: 120,
  joined_at: "2026-01-10T00:00:00Z", currency: "INR",
};

/** Width/height from the PNG IHDR chunk. */
function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString()).toBe("PNG");
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function render(stats: object, persona: string) {
  const res = await renderCard(stats, persona, NOW);
  expect(res.headers.get("content-type")).toBe("image/png");
  const buf = Buffer.from(await res.arrayBuffer());
  if (process.env.WRAPPED_CARD_OUT) writeFileSync(`${process.env.WRAPPED_CARD_OUT}/${persona}.png`, buf);
  return buf;
}

describe("renderCard", () => {
  it("renders a 1080×1920 PNG with all three stats and the time hero", async () => {
    expect(pngSize(await render(FULL, "steady_planner"))).toEqual({ w: 1080, h: 1920 });
  }, 30_000);

  it("renders a brand-new user with nothing to show", async () => {
    const buf = await render({ joined_at: "2026-12-10T00:00:00Z", currency: "USD" }, "fresh_start");
    expect(pngSize(buf)).toEqual({ w: 1080, h: 1920 });
  }, 30_000);

  it("renders the spends fallback and a long persona line", async () => {
    const buf = await render({ ...FULL, sms_logged: 0, cycles_total: 0, nw_base: null }, "debt_slayer");
    expect(pngSize(buf)).toEqual({ w: 1080, h: 1920 });
  }, 30_000);
});
