import { expect, test } from "vitest";
import { resolveView, tabs, viewHref } from "./navigation";

test("three tabs, the Garden first, and frozen screens keep their address", () => {
  expect(tabs.map(([key]) => key)).toEqual(["focus", "soul", "settings"]);
  for (const view of [...tabs.map(([key]) => key), "plan", "friends", "vault", "trees", "reports", "status", "hub", "prof", "rankup"] as const) {
    expect(resolveView(new URL(viewHref(view), "http://localhost").hash.slice(1))).toBe(view);
  }
  expect(["", "unknown"].map(resolveView)).toEqual(["focus", "focus"]);
  expect(["account", "language", "privacy", "backup", "party-ABC"].map(resolveView)).toEqual(["settings", "settings", "settings", "settings", "friends"]);
});
