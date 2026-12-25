import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { applyIntent, type Intent } from "../core-engine/intents";
import { toRow } from "./db";
import { act, db, useStore } from "./store";

const at = "2026-01-02T00:00:00.000Z";
/** 100 XP for INT, which is one step of 0.1 below 2.0. */
const focus = (clientEventId: string, occurredAt = at): Intent => ({ clientEventId, occurredAt, kind: "focus_complete", statKey: "INT", durationMinutes: 25 });
const int = () => useStore.getState().engine!.profile.stats.INT.value;
const queued = async () => (await db.syncOutbox.orderBy("seq").toArray()).map((row) => row.clientEventId);
const reload = () => useStore.getState().load(newProfile(at));

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  await reload();
  await useStore.getState().setEngine(initialState(newProfile(at)));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("saves an action and its result, and ignores a repeated one", async () => {
  await useStore.getState().dispatch(focus("a"));
  await useStore.getState().dispatch(focus("a"));
  expect(int()).toBe(1.1);
  expect(await queued()).toEqual(["a"]);
  await reload();
  expect(int()).toBe(1.1);
  expect(useStore.getState()).toMatchObject({ fresh: false, pending: [focus("a")] });
});

it("does not queue an action that earns nothing", async () => {
  await useStore.getState().dispatch({ clientEventId: "a", occurredAt: at, kind: "rank_up_attempt", statKey: "STR", sessionId: "t", score: 100 });
  expect(await queued()).toEqual([]);
});

it("writes an action that failed to save together with the next one", async () => {
  vi.spyOn(db.snapshot, "put").mockRejectedValueOnce(new Error("disk full"));
  await expect(useStore.getState().dispatch(focus("a"))).rejects.toThrow("disk full");
  expect(int()).toBe(1.1);
  expect(await queued()).toEqual([]);
  await useStore.getState().dispatch(focus("b"));
  expect(await queued()).toEqual(["a", "b"]);
});

it("adds an action another tab saved when that tab's result was overwritten", async () => {
  await useStore.getState().dispatch(focus("a"));
  await db.syncOutbox.add({ clientEventId: "other-tab", intent: focus("other-tab") });
  await reload();
  expect(int()).toBe(1.2);
});

it("keeps waiting actions on top of the server's state and removes only the answered ones", async () => {
  await useStore.getState().dispatch(focus("a"));
  await useStore.getState().dispatch(focus("b"));
  await db.syncOutbox.add({ clientEventId: "other-tab", intent: focus("other-tab") });
  const [first] = useStore.getState().pending;
  const base = applyIntent(applyIntent(initialState(newProfile(at)), focus("other-device")), focus("a"));
  await useStore.getState().rebase(base, new Set([first]));
  expect(int()).toBe(1.3);
  expect(await queued()).toEqual(["b", "other-tab"]);
  expect((await db.snapshot.get("main"))!.profile.stats.INT.value).toBe(1.3);
  expect(base.profile.stats.INT.value).toBe(1.2);
});

it("holds no token-like data on disk", async () => {
  await useStore.getState().dispatch(focus("a"));
  await db.sync.put({ id: "main", account: { id: "u", email: "a@example.com" }, signedIn: true, rejected: [] });
  const dump = JSON.stringify(await Promise.all(db.tables.map((table) => table.toArray())));
  expect(dump).toContain("a@example.com");
  expect(dump).not.toMatch(/token|authorization|bearer|jwt|password|cookie/i);
});

it("round-trips the state through its saved row", async () => {
  await useStore.getState().dispatch(focus("a"));
  const { engine } = useStore.getState();
  await reload();
  expect(toRow(useStore.getState().engine!)).toEqual(toRow(engine!));
});

it("shows what idle days cost at once and saves it with the next action, so a wrong clock costs nothing", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T12:00:00Z") });
  const profile = newProfile(new Date().toISOString());
  for (const stat of Object.values(profile.stats)) Object.assign(stat, { value: 4, rankCeiling: 5 });
  await useStore.getState().setEngine(initialState({ ...profile, level: 4, peakLevel: 4 }));
  await useStore.getState().dispatch(focus("a", "2027-01-01T12:00:00.000Z"));
  const { look } = useStore.getState();
  const str = () => {
    const { engine, saved } = useStore.getState();
    return [engine!.profile.stats.STR.value, saved!.profile.stats.STR.value];
  };
  const onDisk = async () => (await db.snapshot.get("main"))!.profile.stats.STR.value;
  vi.setSystemTime("2027-03-01T12:00:00Z");
  look();
  expect(str()).toEqual([2.9, 4]); // Level 2, where nothing rusts any more.
  await reload();
  expect(str()).toEqual([2.9, 4]);
  vi.setSystemTime("2027-01-02T12:00:00Z");
  look();
  expect(str()).toEqual([4, 4]);
  vi.setSystemTime("2027-01-08T12:00:00Z"); // The sixth idle day ended on January 7, which is over everywhere by now.
  look();
  expect(str()).toEqual([3.9, 4]);
  expect(await onDisk()).toBe(4);
  await useStore.getState().dispatch(focus("b", "2027-01-08T12:00:00.000Z"));
  expect(str()).toEqual([3.9, 3.9]);
  expect(await onDisk()).toBe(3.9);
});

it("applies what the player does now under one ID, and survives a disk that is full", async () => {
  vi.spyOn(db.snapshot, "put").mockRejectedValueOnce(new Error("disk full"));
  act({ kind: "tempo_change", tempoMode: "sprint" }, new Date(at), "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f");
  act({ kind: "tempo_change", tempoMode: "recovery" }, new Date(at), "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f");
  expect(useStore.getState().engine!.profile.tempoMode).toBe("sprint");
  await vi.waitFor(() => { expect(db.snapshot.put).toHaveBeenCalled(); });
  await useStore.getState().dispatch(focus("a"));
  expect((await queued()).length).toBe(2);
});
