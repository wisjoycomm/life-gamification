import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { applyIntent, type Intent } from "../core-engine/intents";
import { toRow } from "./db";
import { db, useStore } from "./store";

const at = "2026-01-02T00:00:00.000Z";
/** 100 XP for INT, which is one step of 0.1 below 2.0. */
const focus = (clientEventId: string): Intent => ({ clientEventId, occurredAt: at, kind: "focus_complete", statKey: "INT", durationMinutes: 25 });
const int = () => useStore.getState().engine!.profile.stats.INT.value;
const queued = async () => (await db.syncOutbox.orderBy("seq").toArray()).map((row) => row.clientEventId);
const reload = () => useStore.getState().load(newProfile(at));

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  await reload();
  await useStore.getState().setEngine(initialState(newProfile(at)));
});
afterEach(() => { vi.restoreAllMocks(); });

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
