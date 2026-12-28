import { expect, test } from "vitest";
import { newProfile, STAT_KEYS } from "./index";
import { ACTIVITIES, activityStat } from "./activities";

test("the activities feed all eight stats, one to three each", () => {
  expect(new Set(ACTIVITIES.flatMap(({ stats }) => stats))).toEqual(new Set(STAT_KEYS));
  expect(ACTIVITIES.every(({ stats }) => stats.length <= 3)).toBe(true);
});

test("a session feeds the weakest of its stats", () => {
  const { stats } = newProfile("2026-01-01T00:00:00Z");
  expect(activityStat("deep", stats)).toBe("INT");
  stats.INT.value = 1.1;
  expect(activityStat("deep", stats)).toBe("PROF");
});
