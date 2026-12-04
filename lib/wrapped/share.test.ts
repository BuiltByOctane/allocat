import { describe, expect, it } from "vitest";
import { fetchCardFile } from "@/lib/wrapped/share";

const res = (status: number, type: string, body = "x") =>
  new Response(body, { status, headers: { "content-type": type } });

describe("fetchCardFile", () => {
  it("returns a named PNG file", async () => {
    const f = await fetchCardFile("/card", async () => res(200, "image/png", "png-bytes"));
    expect(f.name).toBe("allocat-wrapped-2026.png");
    expect(f.type).toBe("image/png");
    expect(f.size).toBe(9);
  });
  it("rejects an expired link (404)", async () => {
    await expect(fetchCardFile("/card", async () => res(404, "text/plain"))).rejects.toThrow();
  });
  it("rejects a rate-limited response (429)", async () => {
    await expect(fetchCardFile("/card", async () => res(429, "text/plain"))).rejects.toThrow();
  });
  it("rejects an HTML error page served with 200", async () => {
    await expect(fetchCardFile("/card", async () => res(200, "text/html", "<html>"))).rejects.toThrow();
  });
});
