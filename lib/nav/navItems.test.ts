import { describe, expect, it } from "vitest";
import { hrefForPath, navItems, PAGER_TABS, PROFILE_OWNED } from "./navItems";

describe("hrefForPath", () => {
  it("resolves primary tabs and their sub-routes", () => {
    expect(hrefForPath("/dashboard")).toBe("/dashboard");
    expect(hrefForPath("/budget")).toBe("/budget");
    expect(hrefForPath("/profile/edit")).toBe("/profile");
  });

  it.each(PROFILE_OWNED)("keeps Profile active on %s", (route) => {
    expect(hrefForPath(route)).toBe("/profile");
    expect(hrefForPath(`${route}/x`)).toBe("/profile");
  });

  it("covers every page reached from Profile", () => {
    for (const r of ["/whats-new", "/support", "/activity", "/sms", "/transactions", "/reports", "/notifications"]) {
      expect(hrefForPath(r)).toBe("/profile");
    }
  });

  it("does not match a route that merely shares a prefix", () => {
    expect(hrefForPath("/smsx")).toBe("/dashboard");
  });

  it("resolves the AI and Wealth tabs", () => {
    expect(hrefForPath("/chat")).toBe("/chat");
    expect(hrefForPath("/wealth")).toBe("/wealth");
  });

  it("keeps Wealth active on the routes it absorbed", () => {
    for (const r of ["/net-worth", "/debt", "/goals", "/debt/lent"]) {
      expect(hrefForPath(r)).toBe("/wealth");
    }
  });

  it("puts the AI tab in the middle and keeps it out of the swipe pager", () => {
    expect(navItems.map((i) => i.href)).toEqual(["/dashboard", "/budget", "/chat", "/wealth", "/profile"]);
    expect(PAGER_TABS.map((i) => i.href)).toEqual(["/dashboard", "/budget", "/wealth", "/profile"]);
  });
});
