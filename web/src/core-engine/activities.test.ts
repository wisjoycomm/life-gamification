import { expect, test } from "vitest";
import { newProfile, STAT_KEYS } from "./index";
import { ACTIVITIES, activityStat } from "./activities";

test("the activities feed all eight stats, one or two each", () => {
  expect(new Set(ACTIVITIES.flatMap(({ stats }) => stats))).toEqual(new Set(STAT_KEYS));
  expect(ACTIVITIES.every(({ stats }) => stats.length <= 2)).toBe(true);
});

test("a session feeds the weaker stat of its pair, and one that can still grow before a locked one", () => {
  const { stats } = newProfile("2026-01-01T00:00:00Z");
  expect(activityStat("deep", stats)).toBe("INT");
  stats.INT.value = 1.1;
  expect(activityStat("deep", stats)).toBe("PROF");
  stats.PROF.rankLocked = true;
  expect(activityStat("deep", stats)).toBe("INT");
});
