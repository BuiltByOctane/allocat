import { beforeEach, describe, expect, it, vi } from "vitest";

const syncPremium = vi.fn(async (id: string) => ({ otherAccount: !id }));
vi.mock("@/lib/server/premiumSync", () => ({ syncPremium: (id: string) => syncPremium(id) }));

import { POST } from "./route";

const USER = "4f0c3f4e-1d2b-4c5a-9e8f-0a1b2c3d4e5f";
const post = (body: unknown, auth = "Bearer s3cret") =>
  POST(new Request("http://localhost/api/adapty/webhook", { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) }));

beforeEach(() => {
  process.env.ADAPTY_WEBHOOK_SECRET = "s3cret";
  syncPremium.mockReset();
  syncPremium.mockResolvedValue({ otherAccount: false });
});

describe("POST /api/adapty/webhook", () => {
  it("401 without the secret", async () => {
    expect((await post({ event_type: "subscription_started", customer_user_id: USER }, "Bearer nope")).status).toBe(401);
    expect(syncPremium).not.toHaveBeenCalled();
  });

  it("answers Adapty's save check ({} in, {} out)", async () => {
    const res = await post({});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
  });

  it("syncs the account the event is about", async () => {
    expect((await post({ event_type: "subscription_renewed", customer_user_id: USER })).status).toBe(200);
    expect(syncPremium).toHaveBeenCalledWith(USER);
  });

  it("skips events with no AlloCat account", async () => {
    expect((await post({ event_type: "subscription_started", customer_user_id: null })).status).toBe(200);
    expect(syncPremium).not.toHaveBeenCalled();
  });

  it("500 when the sync fails, so Adapty sends it again", async () => {
    syncPremium.mockRejectedValue(new Error("down"));
    expect((await post({ event_type: "non_subscription_purchase", customer_user_id: USER })).status).toBe(500);
  });
});
