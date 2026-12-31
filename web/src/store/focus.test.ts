import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { isMysterySeed } from "../ui/focus/garden-pcg";
import { focusRemaining, isRooted, mergeFocusData, strictLimitMs, useFocusStore, wiltAt } from "./focus";
import { weekOf } from "./plan";
import { db, useStore } from "./store";

test("focus pauses, grows with or without a note, and withers once after the strict limit", () => {
  const { select, toggle, observe, complete, abandon } = useFocusStore.getState();
  select({ duration: 25, activity: "connect" });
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
  expect(useFocusStore.getState().history).toEqual([{ status: "grown", target: "CHA", note: "Shipped a patch.", minutes: 25 }]);

  const away = end + strictLimitMs + 2_000;
  toggle(away - 1_000);
  observe(away, true);
  observe(away + strictLimitMs + 1, false);
  abandon(away + strictLimitMs + 2);
  expect(useFocusStore.getState().session).toBeNull();
  expect(useFocusStore.getState().history.slice(1)).toEqual([{ status: "withered" }]);
  // The tree withers but keeps its minutes, and the next session brings it back.
  expect(useFocusStore.getState().activeTree).toMatchObject({ withered: true, grownMinutes: 25, sessions: [{ minutes: 25, note: "Shipped a patch." }] });

  toggle(away + strictLimitMs + 3);
  expect(wiltAt(useFocusStore.getState(), away + strictLimitMs + 3)).toBe(1);
  abandon(away + strictLimitMs + 4);
  expect(useFocusStore.getState().history.at(-1)).toEqual({ status: "withered" });
  expect(useFocusStore.getState().history).toHaveLength(3);

  const pauseBase = away + strictLimitMs + 10_000;
  toggle(pauseBase);
  toggle(pauseBase + 1_000);
  expect(useFocusStore.getState().session?.status).toBe("paused");
  observe(pauseBase + 2_000, true);
  observe(pauseBase + 2_000 + strictLimitMs + 5_000, false);
  expect(useFocusStore.getState().session?.status).toBe("paused");
  expect(useFocusStore.getState().history).toHaveLength(3);

  // The note is the player's own choice.
  toggle(pauseBase + 100_000);
  observe(pauseBase + 100_000 + 90 * 60_000, false);
  complete("   ", pauseBase + 100_000 + 90 * 60_000);
  expect(useFocusStore.getState().session).toBeNull();
  expect(useFocusStore.getState().history.at(-1)).toMatchObject({ status: "grown", note: "" });
});

test("trees accumulate session minutes across multiple sessions before maturing into the forest", () => {
  useFocusStore.setState((s) => ({
    ...s,
    session: null,
    awaySince: null,
    forest: [],
    justMatured: null,
    activeTree: { ...s.activeTree, grownMinutes: 0, sessions: [] },
  }));

  const store = useFocusStore.getState();
  store.selectSpecies("blossom");
  expect(useFocusStore.getState().activeTree.targetMinutes).toBe(210);
  expect(useFocusStore.getState().activeTree.grownMinutes).toBe(0);

  store.select({ duration: 90, activity: "deep" });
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
  expect(finalState.forest[0].sessions?.map(({ minutes, note }) => [minutes, note])).toEqual([[90, "Session 1"], [90, "Session 2"], [50, "Session 3"]]);
  // 230 minutes for a tree of 210: the rest is not lost.
  expect(finalState.activeTree).toMatchObject({ species: "blossom", grownMinutes: 20, sessions: [] });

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

test("a tree with a session of its own keeps its kind, and another choice is for the next one", () => {
  useFocusStore.setState((state) => ({ ...state, session: null, awaySince: null, justMatured: null }));
  const { selectSpecies, selectVariant, setActiveTreeMinutes, select, toggle, observe, complete } = useFocusStore.getState();
  const tree = () => useFocusStore.getState().activeTree;
  const focus = (at: number, note: string) => { toggle(at); observe(at + 90 * 60_000, false); complete(note, at + 90 * 60_000); };
  selectVariant("willow", 0, 77);
  setActiveTreeMinutes(0);
  useFocusStore.setState({ activeTree: { ...tree(), grownMinutes: 20, sessions: [] } });
  // Minutes left over from the tree before do not count as roots.
  expect(isRooted(tree())).toBe(false);
  selectSpecies("fruit");
  expect(tree()).toMatchObject({ species: "fruit", targetMinutes: 270, grownMinutes: 20 });

  select({ duration: 90 });
  focus(1_000_000, "one");
  expect(isRooted(tree())).toBe(true);
  selectSpecies("pine");
  expect(tree()).toMatchObject({ species: "fruit", grownMinutes: 110 });
  expect(useFocusStore.getState().preferredSpecies).toBe("pine");
  focus(20_000_000, "two");
  focus(40_000_000, "three");
  expect(useFocusStore.getState().forest.at(-1)).toMatchObject({ species: "fruit", completedAt: 40_000_000 + 90 * 60_000 });
  expect(tree()).toMatchObject({ species: "pine", grownMinutes: 20 });

  // A tree from before the app kept a list of sessions has roots when it has minutes.
  const { sessions, ...old } = tree();
  expect(sessions).toEqual([]);
  expect(isRooted(old)).toBe(true);
  expect(isRooted({ ...old, grownMinutes: 0 })).toBe(false);
  const kept = mergeFocusData({ activeTree: { ...tree(), withered: true, sessions: [{ at: 1, minutes: 25, note: "x" }] } }, useFocusStore.getState());
  expect(kept.activeTree).toMatchObject({ withered: true, sessions: [{ at: 1, minutes: 25, note: "x" }] });
});

test("a finished session awards Stat-XP once, respects the daily cap and counts for the week", async () => {
  const start = Date.UTC(2026, 0, 7, 3);
  await useStore.getState().setEngine(initialState(newProfile(new Date(start).toISOString())));
  useFocusStore.setState({ session: null, awaySince: null });
  useFocusStore.getState().select({ duration: 90, activity: "connect" }); // One stat only, so the daily limit of a stat is reached.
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
  expect(useStore.getState().engine?.profile.stats.CHA).toMatchObject({ value: 1.5, xp: 0 });
  expect(weekOf(useStore.getState().engine!, new Date(start)).focusMinutes).toEqual({ done: 270, target: 480 });
  await expect.poll(async () => (await db.snapshot.get("main"))?.profile.stats.CHA.value).toBe(1.5);
});

/** A character with WIS to lose, in a year where the rules about idle days count. */
async function wise(at: number) {
  const profile = newProfile(new Date(at).toISOString());
  for (const stat of Object.values(profile.stats)) Object.assign(stat, { value: 3.4, rankCeiling: 4 });
  await useStore.getState().setEngine(initialState({ ...profile, level: 3, peakLevel: 3 }));
  useFocusStore.setState({ session: null, awaySince: null, history: [] });
}
const wis = () => useStore.getState().engine!.profile.stats.WIS.value;

test("giving up or staying away costs no stat", async () => {
  const at = Date.UTC(2027, 0, 7, 3);
  await wise(at);
  const { toggle, abandon, observe } = useFocusStore.getState();
  toggle(at);
  abandon(at + 1000);
  toggle(at + 2000);
  observe(at + 3000, true);
  observe(at + 3000 + strictLimitMs + 1, false);
  expect(useFocusStore.getState().history).toEqual([{ status: "withered" }, { status: "withered" }]);
  expect(wis()).toBe(3.4);
});

test("two open tabs report the same session once", async () => {
  const at = Date.UTC(2027, 0, 7, 3), end = at + 25 * 60_000;
  await wise(at);
  const { select, toggle, observe, complete, abandon } = useFocusStore.getState();
  select({ duration: 25, activity: "deep" });
  toggle(at);
  toggle(at + 1000);
  toggle(at + 2000);
  const otherTab = useFocusStore.getState();
  expect(otherTab.session?.id).toMatch(/^[0-9a-f-]{36}$/);
  abandon(at + 3000);

  toggle(at);
  observe(end, false);
  const ready = useFocusStore.getState();
  complete("Done", end);
  const { xp } = useStore.getState().engine!.profile.stats.INT;
  useFocusStore.setState(ready);
  complete("Done", end);
  expect(xp).toBe(100);
  expect(useStore.getState().engine!.profile.stats.INT.xp).toBe(xp);
});

test("a Mystery Seed changes the tree, keeps its minutes and is used up once", async () => {
  const at = Date.UTC(2027, 0, 7, 3);
  await wise(at);
  const store = useFocusStore.getState();
  const tree = () => useFocusStore.getState().activeTree;
  store.selectVariant("oak", 1, 77);
  store.setActiveTreeMinutes(60);
  store.plantMysterySeed();
  expect(tree()).toMatchObject({ seed: 77, variantIndex: 1 }); // There is no seed to plant.
  const { engine, setEngine } = useStore.getState();
  await setEngine({ ...engine!, profile: { ...engine!.profile, mysterySeeds: 2 } });
  store.toggle(at);
  store.plantMysterySeed();
  expect(tree().seed).toBe(77); // Not while a session runs.
  store.abandon(at + 1000);
  store.plantMysterySeed();
  expect(isMysterySeed(tree().seed)).toBe(true);
  expect(tree()).toMatchObject({ species: "oak", grownMinutes: 60, variantIndex: undefined });
  store.plantMysterySeed();
  store.selectSpecies("pine");
  expect(isMysterySeed(tree().seed)).toBe(true);
  expect(useStore.getState().engine!.profile.mysterySeeds).toBe(1);
});

test("a withered tree comes back little by little during the next session, not in one moment", () => {
  const activeTree = { ...useFocusStore.getState().activeTree, withered: true as const }, minute = 60_000;
  expect(wiltAt({ activeTree: { ...activeTree, withered: undefined }, duration: 25, session: null }, 0)).toBe(0);
  expect(wiltAt({ activeTree, duration: 25, session: null }, 0)).toBe(1);
  const at = (minutes: number, duration = 25) => wiltAt({ activeTree, duration, session: { status: "running", endsAt: duration * minute } }, minutes * minute);
  expect(at(0)).toBe(1);
  const steps = [0, 0.25, 0.5, 1, 2, 3, 4, 5].map((minutes) => at(minutes));
  expect(steps.every((wilt, i) => i === 0 || wilt < steps[i - 1])).toBe(true);
  expect(at(0.25)).toBeGreaterThan(0.8);
  expect([at(5), at(20)]).toEqual([0, 0]);
  // A pause stops the recovery, and a session that waits for its end is through with it.
  expect(wiltAt({ activeTree, duration: 25, session: { status: "paused", remaining: 24 * minute } }, 99 * minute)).toBe(at(1));
  expect(wiltAt({ activeTree, duration: 25, session: { status: "ready" } }, 0)).toBe(0);
});

test("the end of a session clears the withering, giving up keeps it", () => {
  const store = useFocusStore, tree = { ...store.getState().activeTree, grownMinutes: 0, targetMinutes: 300, withered: true as const };
  store.setState({ session: null, activeTree: tree, duration: 25 });
  store.getState().toggle(0);
  expect(store.getState().activeTree.withered).toBe(true);
  store.getState().abandon(60_000);
  expect(wiltAt(store.getState(), 60_000)).toBe(1);
  store.getState().toggle(100_000);
  store.getState().observe(100_000 + 25 * 60_000, false);
  store.getState().complete("");
  expect(store.getState().activeTree).toMatchObject({ grownMinutes: 25 });
  expect(store.getState().activeTree.withered).toBeUndefined();
});
