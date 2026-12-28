import { expect, test } from "vitest";
import { menuViews, primaryViews, resolveView, viewHref } from "./navigation";

test("two tabs and a menu, the Garden first, and frozen screens keep their address", () => {
  expect(primaryViews.map(([key]) => key)).toEqual(["focus", "soul"]);
  expect(menuViews.map(([key]) => key)).toEqual(["plan", "friends", "settings"]);
  for (const view of [...[...primaryViews, ...menuViews].map(([key]) => key), "vault", "trees", "reports", "status", "hub", "prof", "rankup"] as const) {
    expect(resolveView(new URL(viewHref(view), "http://localhost").hash.slice(1))).toBe(view);
  }
  expect(["", "unknown"].map(resolveView)).toEqual(["focus", "focus"]);
  expect(["account", "reminder", "ai", "party-ABC"].map(resolveView)).toEqual(["settings", "settings", "settings", "friends"]);
});
