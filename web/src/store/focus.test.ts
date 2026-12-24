import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { usePlanStore, weeklyQuota } from "./plan";
import { db, useStore } from "./store";
import { focusRemaining, mergeFocusData, strictLimitMs, useFocusStore } from "./focus";

test("focus pauses, grows with a note, and withers once after the strict limit", () => {
  const { select, toggle, observe, complete, abandon } = useFocusStore.getState();
  select({ duration: 25, target: "PROF" });
  toggle(0);
  select({ duration: 90 });
  toggle(1_000);
  expect(focusRemaining(useFocusStore.getState(), 5_000)).toBe(1_499_000);
  toggle(5_000);
  observe(6_000, true);
  observe(6_000 + strictLimitMs, false);
  expect(useFocusStore.getState().session?.status).toBe("running");

  const end = 1_504_000;
  observe(end - 1_000, true);
  observe(end + strictLimitMs, false);
  expect(useFocusStore.getState().session?.status).toBe("ready");
  complete("first\nsecond");
  expect(useFocusStore.getState().history).toEqual([]);
  complete("  Shipped a patch.  ");
  expect(useFocusStore.getState().history).toEqual([{ status: "grown", target: "PROF", note: "Shipped a patch.", minutes: 25 }]);

  const away = end + strictLimitMs + 2_000;
  toggle(away - 1_000);
  observe(away, true);
  observe(away + strictLimitMs + 1, false);
  abandon(away + strictLimitMs + 2);
  expect(useFocusStore.getState().session).toBeNull();
  expect(useFocusStore.getState().history.slice(1)).toEqual([{ status: "withered", wisDelta: -0.1 }]);

  toggle(away + strictLimitMs + 3);
  abandon(away + strictLimitMs + 4);
  expect(useFocusStore.getState().history.at(-1)).toEqual({ status: "withered", wisDelta: -0.1 });
  expect(useFocusStore.getState().history).toHaveLength(3);

  const pauseBase = away + strictLimitMs + 10_000;
  toggle(pauseBase);
  toggle(pauseBase + 1_000);
  expect(useFocusStore.getState().session?.status).toBe("paused");
  observe(pauseBase + 2_000, true);
  observe(pauseBase + 2_000 + strictLimitMs + 5_000, false);
  expect(useFocusStore.getState().session?.status).toBe("paused");
  expect(useFocusStore.getState().history).toHaveLength(3);
});

test("trees accumulate session minutes across multiple sessions before maturing into the forest", () => {
  useFocusStore.setState((s) => ({
    ...s,
    session: null,
    awaySince: null,
    forest: [],
    justMatured: null,
  }));

  const store = useFocusStore.getState();
  store.selectSpecies("blossom");
  store.setActiveTreeMinutes(0);
  expect(useFocusStore.getState().activeTree.targetMinutes).toBe(210);
  expect(useFocusStore.getState().activeTree.grownMinutes).toBe(0);

  store.select({ duration: 90, target: "INT" });
  store.toggle(10_000_000);
  store.observe(10_000_000 + 90 * 60_000, false);
  store.complete("Session 1");
  expect(useFocusStore.getState().activeTree.grownMinutes).toBe(90);
  expect(useFocusStore.getState().forest).toHaveLength(0);
  expect(useFocusStore.getState().justMatured).toBeNull();

  store.toggle(20_000_000);
  store.observe(20_000_000 + 90 * 60_000, false);
  store.complete("Session 2");
  expect(useFocusStore.getState().activeTree.grownMinutes).toBe(180);
  expect(useFocusStore.getState().forest).toHaveLength(0);
  expect(useFocusStore.getState().justMatured).toBeNull();

  store.select({ duration: 50 });
  store.toggle(30_000_000);
  store.observe(30_000_000 + 50 * 60_000, false);
  store.complete("Session 3");

  const finalState = useFocusStore.getState();
  expect(finalState.forest).toHaveLength(1);
  expect(finalState.forest[0].species).toBe("blossom");
  expect(finalState.forest[0].targetMinutes).toBe(210);
  expect(finalState.justMatured?.targetMinutes).toBe(210);
  expect(finalState.activeTree.grownMinutes).toBe(0);

  store.selectVariant("blossom", 2, 12345);
  const selected = useFocusStore.getState();
  expect(selected.activeTree.species).toBe("blossom");
  expect(selected.activeTree.variantIndex).toBe(2);
  expect(selected.activeTree.seed).toBe(12345);
  const merged = mergeFocusData(
    { activeTree: selected.activeTree, forest: selected.forest, preferredSpecies: "blossom" },
    selected,
  );
  expect(merged.activeTree.variantIndex).toBe(2);
});

test("a finished session awards Stat-XP once, respects the daily cap and fills the weekly quota", async () => {
  const start = Date.UTC(2026, 0, 7, 3);
  await usePlanStore.getState().load(new Date(start));
  await useStore.getState().setEngine(initialState(newProfile(new Date(start).toISOString())));
  useFocusStore.setState({ session: null, awaySince: null });
  useFocusStore.getState().select({ duration: 90, target: "INT" });
  const rewards = [0, 1, 2].map((round) => {
    const begin = start + round * 2 * 3_600_000, end = begin + 90 * 60_000;
    useFocusStore.getState().toggle(begin);
    useFocusStore.getState().observe(end, false);
    useFocusStore.getState().complete("Done", end);
    useFocusStore.getState().complete("Done", end); // No session left: ignored.
    const outcome = useFocusStore.getState().history.at(-1);
    return outcome?.status === "grown" ? outcome.reward : undefined;
  });
  // 360 at full rate, then 40 full + 200 at half, then the 600 raw cap.
  expect(rewards).toEqual([{ xp: 360, locked: false }, { xp: 140, locked: false }, { xp: 0, locked: false }]);
  expect(useStore.getState().engine?.profile.stats.INT).toMatchObject({ value: 1.5, xp: 0 });
  expect(weeklyQuota(usePlanStore.getState().plan!, new Date(start)).focusMinutes.done).toBe(270);
  await expect.poll(async () => (await db.snapshot.get("main"))?.profile.stats.INT.value).toBe(1.5);
});
