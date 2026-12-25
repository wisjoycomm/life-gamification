import { expect, test } from "vitest";
import { primaryViews, resolveView, sidebarViews, viewHref } from "./navigation";

test("D1/D2 sidebar and mobile tabs point to valid shell routes", () => {
  expect(primaryViews.map(([key]) => key)).toEqual(["status", "plan", "focus", "soul"]);
  expect(sidebarViews.map(([key]) => key)).toEqual([
    "status", "plan", "focus", "hub", "friends", "soul", "prof", "reports", "settings",
  ]);
  for (const view of [...sidebarViews.map(([key]) => key), "vault", "rankup", "trees"] as const) {
    expect(resolveView(new URL(viewHref(view), "http://localhost").hash.slice(1))).toBe(view);
  }
  expect(resolveView("unknown")).toBe("status");
  expect(["account", "reminder", "ai", "party-ABC"].map(resolveView)).toEqual(["settings", "settings", "settings", "friends"]);
});
