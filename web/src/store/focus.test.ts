import "fake-indexeddb/auto";
import { beforeEach, expect, test } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { describeTree, isMysterySeed, isPremiumColor, premiumColorOf, rollMysterySeed } from "../ui/focus/garden-pcg";
import { cancelMs, canCancel, focusRemaining, isRooted, mergeFocusData, holdLeft, holdLimitMs, nearestChoice, strictLimitMs, witherLimit, useFocusStore, wiltAt } from "./focus";
import { usePlanStore, weekOf } from "./plan";
import { db, useStore } from "./store";
import { useSync } from "./syncWorker";

const edition = (premium: boolean) => useSync.setState({ link: { id: "main", account: { id: "a", email: "" }, signedIn: true, premium, rejected: [] } });
beforeEach(() => edition(true));

test("Free plants plain trees by chance and cannot choose, and Premium can", () => {
  const store = useFocusStore.getState(), seen = new Set<string>();
  /** Another seed for one without roots. */
  const next = () => {
    useFocusStore.setState({ session: { id: "x", status: "paused", remaining: 1_000, pausedAt: 0 }, activeTree: { ...useFocusStore.getState().activeTree, grownMinutes: 0, sessions: [] }, preferredSpecies: "pine" });
    store.replant(1);
    return useFocusStore.getState().activeTree;
  };
  const planted = (count: number) => Array.from({ length: count }, () => { const tree = next(); return { ...describeTree(tree), species: tree.species, seed: tree.seed, variantIndex: tree.variantIndex }; });

  edition(false);
  const free = planted(400);
  for (const tree of free) { seen.add(tree.species); expect([tree.rare, tree.variantIndex]).toEqual([null, undefined]); }
  expect(seen.size).toBe(5); // The pine that was chosen before is only a wish.
  useFocusStore.setState({ session: null });
  const before = useFocusStore.getState().activeTree;
  store.selectSpecies(before.species === "oak" ? "pine" : "oak");
  store.plantMysterySeed();
  expect(useFocusStore.getState().activeTree).toBe(before);

  edition(true);
  const paid = planted(400);
  expect(paid.every(({ species }) => species === "pine")).toBe(true);
  expect(paid.filter(({ rare }) => rare).length).toBeGreaterThan(60);
  const own = paid.filter(({ variant }) => isPremiumColor(variant));
  expect(Math.abs(own.length - 100)).toBeLessThan(50);
  for (const { seed, variant } of own) expect(premiumColorOf(seed, "pine")).toBe(variant);
  useFocusStore.setState({ ...store, session: null });
});

test("focus can be held, grows with or without a note, and withers once after the strict limit", () => {
  const { select, toggle, hold, observe, complete, abandon } = useFocusStore.getState();
  select({ duration: 25, activity: "connect" });
  toggle(0);
  select({ duration: 90 });
  hold(11_000);
  expect(focusRemaining(useFocusStore.getState(), 15_000)).toBe(1_489_000);
  toggle(15_000);
  observe(16_000, true);
  observe(16_000 + strictLimitMs, false);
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

  const next = away + strictLimitMs + 100_000;
  useFocusStore.setState({ activeTree: { ...useFocusStore.getState().activeTree, withers: 0 } });
  toggle(next);
  // The button of a session that runs starts nothing new.
  toggle(next + 1_000);
  // The note is the player's own choice.
  expect(useFocusStore.getState().session?.status).toBe("running");
  observe(next + 90 * 60_000, false);
  complete("   ", next + 90 * 60_000);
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

test("giving up or staying away costs no stat while the tree lives", async () => {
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
  // A session that waits for its end is through with it.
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

test("whoever gives up can change their mind for fifteen seconds in a session", () => {
  const store = useFocusStore, { toggle, hold, observe } = store.getState(), minutes = 25 * 60_000;
  const session = () => store.getState().session;
  store.setState({ session: null, awaySince: null, duration: 25, history: [], activeTree: { ...store.getState().activeTree, withered: undefined, withers: 0 } });
  toggle(0);
  hold(10_000);
  expect([session()?.status, holdLeft(session(), 14_000)]).toEqual(["paused", 11_000]);
  toggle(20_000);
  expect([session()?.status, holdLeft(session(), 90_000)]).toEqual(["running", 5_000]);
  expect(focusRemaining(store.getState(), 20_000)).toBe(minutes - 10_000);
  expect(store.getState().history).toEqual([]);
  // The next time only the rest is left, on screen or not.
  hold(30_000);
  observe(34_999, true);
  expect(session()?.status).toBe("paused");
  observe(35_000, true);
  expect(store.getState()).toMatchObject({ session: null, history: [{ status: "withered" }], activeTree: { withered: true, withers: 1 } });
  // The next session has fifteen seconds of its own.
  toggle(70_000);
  expect(holdLeft(session(), 70_000)).toBe(holdLimitMs);
  hold(81_000);
  toggle(81_000 + holdLimitMs - 500);
  // With less than a second left nobody can answer, so it is over at once.
  hold(110_000);
  expect(session()).toBeNull();
  expect(store.getState().activeTree.withers).toBe(2);
});

test("a session that an older version paused goes on when it is seen", () => {
  const store = useFocusStore;
  store.setState({ awaySince: null, duration: 25, session: { status: "paused", remaining: 600_000 } });
  store.getState().observe(5_000_000, false);
  expect(store.getState().session).toMatchObject({ status: "running", endsAt: 5_600_000 });
});

test("giving up withers the tree little by little, and going on brings it back from there", () => {
  const store = useFocusStore, { toggle, hold, observe } = store.getState();
  const wilt = (now: number) => wiltAt(store.getState(), now);
  store.setState({ session: null, awaySince: null, duration: 25, activeTree: { ...store.getState().activeTree, withered: undefined, withers: 0 } });
  toggle(0);
  expect(wilt(60_000)).toBe(0);
  hold(60_000);
  expect([60_000, 63_000, 66_000].map(wilt)).toEqual([0, expect.closeTo(0.2), expect.closeTo(0.4)]);
  toggle(66_000);
  expect(wilt(66_000)).toBeCloseTo(0.4);
  expect(wilt(80_000)).toBeLessThan(0.4);
  const before = wilt(80_000);
  hold(80_000);
  expect(wilt(80_000)).toBeCloseTo(before);
  // The nine seconds that are left take it the rest of the way.
  expect(wilt(88_999)).toBeGreaterThan(0.99);
  observe(89_000, false);
  expect([store.getState().session?.status, wilt(89_000)]).toEqual([undefined, 1]);
});

test("another tree can be planted while one withers, and the one before dies", () => {
  const store = useFocusStore, forest = store.getState().forest;
  store.setState({
    session: null, awaySince: null, duration: 25, history: [], dead: [], preferredSpecies: "pine",
    activeTree: { seed: 5, species: "oak", grownMinutes: 90, targetMinutes: 300, sessions: [{ at: 1, minutes: 90, note: "" }] },
  });
  store.getState().toggle(0);
  // A running session has no such button.
  store.getState().replant(1_000);
  expect(store.getState().activeTree.seed).toBe(5);
  store.getState().hold(20_000);
  store.getState().replant(24_000);
  const { activeTree, session, history } = store.getState();
  expect(activeTree).toMatchObject({ species: "pine", grownMinutes: 0 });
  expect(activeTree.withered).toBeUndefined();
  expect(session).toMatchObject({ status: "running", endsAt: 24_000 + 25 * 60_000 });
  expect([holdLeft(session, 24_000), wiltAt(store.getState(), 24_000)]).toEqual([holdLimitMs, 0]);
  expect(history).toEqual([{ status: "withered" }]);
  expect(store.getState().forest).toBe(forest);
  expect(store.getState().dead).toMatchObject([{ seed: 5, species: "oak", grownMinutes: 90, completedAt: 24_000 }]);
  // The garden shows how it dries up before the new one appears, and at the age that it had.
  expect(store.getState().justDied).toMatchObject({ seed: 5, stood: expect.closeTo(90 + 1 / 3) });
});

test("a tree that withers too often dies, stays in the collection and costs WIS once a day", async () => {
  const at = Date.UTC(2027, 0, 7, 3), store = useFocusStore;
  await wise(at);
  const plant = (seed: number, withers?: number) => store.setState({
    duration: 25, activeTree: { seed, species: "oak", grownMinutes: 90, targetMinutes: 300, sessions: [{ at: 1, minutes: 90, note: "" }], withers },
  });
  const giveUp = (time: number) => { store.getState().toggle(time); store.getState().abandon(time + 1_000); };
  store.setState({ dead: [], forest: [], justMatured: null, justDied: null });
  plant(5);
  giveUp(at);
  // A session that is finished heals the tree, but what happened still counts.
  store.getState().toggle(at + 10_000);
  store.getState().observe(at + 10_000 + 25 * 60_000, false);
  store.getState().complete("", at + 10_000 + 25 * 60_000);
  expect(store.getState().activeTree).toMatchObject({ seed: 5, grownMinutes: 115, withers: 1 });
  giveUp(at + 40 * 60_000);
  expect(store.getState().activeTree).toMatchObject({ seed: 5, withers: witherLimit - 1, withered: true });
  expect([store.getState().dead, wis()]).toEqual([[], 3.4]);
  // Whoever stays away loses it in the same way.
  store.getState().toggle(at + 50 * 60_000);
  store.getState().observe(at + 51 * 60_000, true);
  store.getState().observe(at + 52 * 60_000, false);
  const dead = { seed: 5, species: "oak", grownMinutes: 115, completedAt: at + 52 * 60_000 };
  expect(store.getState()).toMatchObject({ session: null, forest: [], dead: [dead], justDied: { ...dead, wis: true }, activeTree: { grownMinutes: 0, sessions: [] } });
  expect(store.getState().activeTree.seed).not.toBe(5);
  expect(wis()).toBe(3.3);
  plant(6, witherLimit - 1);
  giveUp(at + 60 * 60_000);
  expect(store.getState()).toMatchObject({ dead: [{ seed: 5 }, { seed: 6 }], justDied: { seed: 6, wis: false } });
  expect(wis()).toBe(3.3);
  store.getState().toggle(at + 70 * 60_000);
  expect(store.getState().justDied).toBeNull();
  // A garden saved before trees could die has none, and one that had withered then has done so once.
  expect(mergeFocusData({}, { ...store.getState(), dead: [] }).dead).toEqual([]);
});

test("a session that has only begun can be cancelled as if it had never been", () => {
  const store = useFocusStore, { toggle, hold } = store.getState(), minutes = 25 * 60_000;
  const activeTree = { ...store.getState().activeTree, withered: true as const, withers: 2 };
  store.setState({ session: null, awaySince: null, duration: 25, history: [], activeTree });
  toggle(0);
  expect([canCancel(store.getState(), cancelMs - 1), canCancel(store.getState(), cancelMs)]).toEqual([true, false]);
  hold(cancelMs - 1);
  expect(store.getState()).toMatchObject({ session: null, history: [], activeTree: { withered: true, withers: 2 } });
  toggle(20_000);
  hold(20_000 + cancelMs);
  expect(store.getState().session).toMatchObject({ status: "paused", remaining: minutes - cancelMs });
  store.setState({ session: null });
});

test("nobody can give up a session whose time is over", () => {
  const store = useFocusStore;
  store.setState({ session: null, awaySince: null, duration: 25, history: [], activeTree: { ...store.getState().activeTree, withered: undefined, withers: 2 } });
  store.getState().toggle(0);
  store.getState().abandon(25 * 60_000);
  expect(store.getState()).toMatchObject({ session: { status: "ready" }, history: [], activeTree: { withers: 2 } });
  store.setState({ session: null });
});

test("three finished sessions with no withering between them take one withering back", () => {
  const store = useFocusStore, hour = 3_600_000;
  let time = Date.UTC(2027, 0, 9, 3);
  const finish = () => { time += hour; store.getState().toggle(time); store.getState().observe(time + 15 * 60_000, false); store.getState().complete("", time + 15 * 60_000); };
  const giveUp = () => { time += hour; store.getState().toggle(time); store.getState().abandon(time + 60_000); };
  const count = () => [store.getState().activeTree.withers, store.getState().activeTree.healed];
  store.setState({ session: null, awaySince: null, duration: 15, activeTree: { seed: 5, species: "oak", grownMinutes: 10, targetMinutes: 390, sessions: [{ at: 1, minutes: 10, note: "" }], withers: 1 } });
  finish(); finish();
  expect(count()).toEqual([1, 2]);
  giveUp();
  expect(count()).toEqual([2, undefined]);
  finish(); finish(); finish();
  expect(count()).toEqual([1, 0]);
  finish(); finish(); finish();
  expect(count()).toEqual([0, 0]);
  // A tree that never withered has nothing to heal, and one from before the app counted has withered once.
  finish();
  expect(count()).toEqual([undefined, undefined]);
  store.setState({ activeTree: { ...store.getState().activeTree, withered: true } });
  finish();
  expect(count()).toEqual([1, 1]);
});

test("a seed that no session has fed is only replaced, and costs nothing", async () => {
  const at = Date.UTC(2027, 0, 8, 3), store = useFocusStore;
  await wise(at);
  const before = wis();
  store.setState({
    session: null, awaySince: null, duration: 30, dead: [], justDied: null, preferredSpecies: "pine",
    activeTree: { seed: 5, species: "oak", grownMinutes: 12, targetMinutes: 390, sessions: [], withers: witherLimit - 1 },
  });
  store.getState().toggle(at);
  store.getState().abandon(at + 20 * 60_000);
  expect(store.getState()).toMatchObject({ session: null, dead: [], justDied: { seed: 5, wis: false, stood: 32 }, activeTree: { species: "pine", grownMinutes: 12, sessions: [] } });
  expect(store.getState().activeTree.withers).toBeUndefined();
  expect(wis()).toBe(before);
  // A Mystery Seed was earned, so the next one is a Mystery Seed too.
  store.setState({ activeTree: { ...store.getState().activeTree, seed: rollMysterySeed(), withers: witherLimit - 1 } });
  store.getState().toggle(at + 40 * 60_000);
  store.getState().abandon(at + 41 * 60_000);
  expect(isMysterySeed(store.getState().activeTree.seed)).toBe(true);
});

test("a withered tree remembers how old it looked when the player was last there", () => {
  const store = useFocusStore;
  store.setState({ session: null, awaySince: null, duration: 30, activeTree: { seed: 5, species: "oak", grownMinutes: 60, targetMinutes: 390, sessions: [{ at: 1, minutes: 60, note: "" }] } });
  store.getState().toggle(0);
  store.getState().observe(10 * 60_000, true);
  store.getState().observe(5 * 3_600_000, false);
  expect(store.getState().activeTree).toMatchObject({ withered: true, grownMinutes: 60, stood: expect.closeTo(70 + strictLimitMs / 60_000) });
});

test("a length that is no longer offered moves to the closest one", () => {
  expect([10, 20, 25, 35, 50, 55, 70, 80, 90].map(nearestChoice)).toEqual([15, 15, 30, 30, 45, 60, 60, 90, 90]);
});

test("the introduction is for new players only", () => {
  const now = useFocusStore.getState(), grown = { status: "grown" as const, target: "INT" as const, note: "" };
  expect(mergeFocusData(undefined, { ...now, history: [], introduced: false }).introduced).toBe(false);
  // Saved before there was an introduction, by someone who knows the garden.
  expect(mergeFocusData({ history: [grown] }, now).introduced).toBe(true);
  expect(mergeFocusData({ history: [grown], introduced: false }, now).introduced).toBe(false);
});

test("a grown tree becomes a card with a number, a signature and what its sessions have seen", () => {
  usePlanStore.setState({ plan: { playerName: "An" } as never });
  const now = new Date(2027, 9, 8, 22, 30).getTime(), tree = useFocusStore.getState().activeTree;
  useFocusStore.setState({
    duration: 90, forest: [], home: 7, kept: [], place: null, weather: "auto", activeTree: { ...tree, grownMinutes: tree.targetMinutes - 10, sessions: [] },
    session: { id: "00000000-0000-4000-8000-000000000001", status: "ready", endedAt: now },
  });
  useFocusStore.getState().complete("", now + 60_000);
  const [card] = useFocusStore.getState().forest;
  expect(card).toMatchObject({ owner: "An", sessions: [{ minutes: 90, sight: { place: { biome: "hills" }, wild: true } }] });
  expect(card.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(card.sessions![0].sight!.at).toBeLessThanOrEqual(now);
  // Trees from before there were cards get a number too, the same at every start.
  const old = { ...card, id: undefined }, load = () => mergeFocusData({ forest: [old], home: 7 }, useFocusStore.getState()).forest[0].id;
  expect(load()).toMatch(/^[0-9a-f]{16}$/);
  expect(load()).toBe(load());
  usePlanStore.setState({ plan: null });
});
