import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { LOCAL_ACCOUNT, vaultDb } from "../ui/vault/storage";
import { createVault, createVaultSession } from "../vault";
import { createBackup, parseBackup, restoreBackup } from "./backup";
import { usePlanStore } from "./plan";
import { act, db, useStore } from "./store";
import type { SyncRow } from "./db";

const at = "2026-01-07T03:00:00.000Z";
const eventId = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const link: SyncRow = { id: "main", account: { id: "u", email: "a@example.com" }, signedIn: true, rejected: [] };
function memoryStorage(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}
const focusText = (session: object) => JSON.stringify({ state: { duration: 25, target: "INT", session, history: [] } });
const wipe = () => Promise.all([...db.tables, ...vaultDb.tables].map((table) => table.clear()));

beforeEach(async () => {
  await wipe();
  usePlanStore.setState({ plan: null });
  await usePlanStore.getState().load();
  usePlanStore.getState().setPlayer({ name: " An ", focusAxes: ["STR", "WIS", "SOUL"] });
  await usePlanStore.getState().save();
  useStore.setState({ pending: [] });
  await useStore.getState().setEngine(initialState(newProfile(at)));
  await useStore.getState().dispatch({ clientEventId: eventId, occurredAt: at, kind: "focus_complete", statKey: "INT", durationMinutes: 25 });
  await vaultDb.plain.put({ data: { goals: ["x"] }, rev: "r1" }, [LOCAL_ACCOUNT, "soul_chronicle"]);
  await vaultDb.prefs.put({ disabled: true }, LOCAL_ACCOUNT);
});

it("round-trips every store through a JSON file onto an empty device", async () => {
  const backup = await createBackup(memoryStorage({ "lifeos-garden-biome": "lake", "lifeos-ai-assist": "{}", other: "x" }));
  expect(backup.local).toEqual({ "lifeos-garden-biome": "lake" });
  expect(backup.plan).toMatchObject({ playerName: "An", focusAxes: ["STR", "WIS", "SOUL"] });
  const file = JSON.stringify(backup);
  await wipe();
  const target = memoryStorage({ "lifeos-focus": "old" });
  await restoreBackup(parseBackup(file), target);
  expect([...target.map]).toEqual([["lifeos-garden-biome", "lake"]]);
  expect(await createBackup(target, new Date(backup.exportedAt))).toEqual(JSON.parse(file));
  useStore.setState({ engine: null });
  await useStore.getState().load(newProfile(at));
  expect(useStore.getState()).toMatchObject({ fresh: false, engine: { profile: { stats: { INT: { value: 1.1, xp: 0 } } } } });
});

it("keeps an enabled vault encrypted in the file and unlockable after a restore", async () => {
  // The vault session listens for page events, which Node does not have.
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", new EventTarget());
  const { setup } = await createVault("correct horse battery");
  const session = createVaultSession(() => {});
  await session.unlockPassword(setup, "correct horse battery");
  await wipe();
  await vaultDb.setups.put(setup, LOCAL_ACCOUNT);
  await vaultDb.entries.put(await session.encrypt("cha_contacts", "secret name"), [LOCAL_ACCOUNT, "cha_contacts"]);
  const file = JSON.stringify(await createBackup(memoryStorage()));
  expect(file).not.toContain("secret name");
  await wipe();
  await restoreBackup(parseBackup(file), memoryStorage());
  const restored = createVaultSession(() => {});
  await restored.unlockPassword((await vaultDb.setups.get(LOCAL_ACCOUNT))!, "correct horse battery");
  expect(await restored.decrypt("cha_contacts", (await vaultDb.entries.get([LOCAL_ACCOUNT, "cha_contacts"]))!)).toBe("secret name");
  session.dispose();
  restored.dispose();
  vi.unstubAllGlobals();
});

it("rejects files that are not a usable backup", async () => {
  const good = JSON.parse(JSON.stringify(await createBackup(memoryStorage())));
  good.local["lifeos-focus"] = focusText({ status: "ready", id: eventId });
  expect(() => parseBackup(JSON.stringify(good))).not.toThrow();
  // A tree from before the app kept a list of its sessions, and one with the list.
  const tree = { seed: 1, species: "oak", grownMinutes: 390, targetMinutes: 390, completedAt: 1 };
  const forest = (...trees: object[]) => JSON.stringify({ state: { duration: 25, target: "INT", session: null, history: [], forest: trees } });
  good.local["lifeos-focus"] = forest(tree, { ...tree, sessions: [{ at: 1, minutes: 25, note: "x" }] });
  expect(() => parseBackup(JSON.stringify(good))).not.toThrow();
  const broken: ((b: typeof good) => void)[] = [
    (b) => { b.version = 2; },
    (b) => { b.snapshot.profile.stats.STR.value = 99; },
    (b) => { delete b.snapshot.profile.stats.SOUL; },
    (b) => { b.plan.quests = {}; },
    (b) => { b.vault.plain[0].scope = "other"; },
    (b) => { b.local["lifeos-focus"] = forest({ ...tree, species: "cactus" }); },
    (b) => { const saved = JSON.parse(forest(tree)); saved.state.bought = [{ biome: "moon", land: 3 }]; b.local["lifeos-focus"] = JSON.stringify(saved); },
    (b) => { b.local["lifeos-focus"] = forest({ ...tree, sessions: [{ at: 1, minutes: "25", note: "x" }] }); },
    (b) => { b.outbox[0].clientEventId = "other"; },
    // The server refuses to read a request with one of these, which would stop sync for good.
    (b) => { b.outbox[0].clientEventId = b.outbox[0].intent.clientEventId = "e1"; },
    (b) => { b.outbox[0].intent.occurredAt = "yesterday"; },
    (b) => { b.outbox[0].intent.occurredAt = "2026-01-07"; },
    (b) => { b.outbox[0].intent.kind = "award"; },
    (b) => { b.outbox[0].intent.xp = 9000; },
    (b) => { b.outbox[0].intent.durationMinutes = "25"; },
    (b) => { b.outbox[0].intent.score = 80.5; },
    (b) => { b.outbox[0].intent = { ...b.outbox[0].intent, kind: "tempo_change", tempoMode: "fast" }; },
    (b) => { b.outbox[0].intent = { ...b.outbox[0].intent, kind: "rest_day_activate", day: "today" }; },
    (b) => { b.snapshot.profile.tempoMode = "fast"; },
    (b) => { b.snapshot.profile.hubTickets = -1; },
    (b) => { b.snapshot.days[0][1].rest = "yes"; },
    (b) => { b.plan.tempo = "fast"; },
    // This ID ends up in an action, so the same rule holds for it.
    (b) => { b.local["lifeos-focus"] = focusText({ status: "ready", id: "x" }); },
  ];
  for (const change of broken) {
    const copy = structuredClone(good);
    change(copy);
    expect(() => parseBackup(JSON.stringify(copy)), String(change)).toThrow();
  }
  expect(() => parseBackup("not json")).toThrow();
});

it("reads the unsent rewards of an older file and drops one that the server could not read", async () => {
  const old = JSON.parse(JSON.stringify(await createBackup(memoryStorage())));
  old.outbox = [
    { seq: 1, clientEventId: eventId, action: { clientEventId: eventId, occurredAt: at, kind: "award", statKey: "INT", xp: 100 } },
    { seq: 2, clientEventId: "e2", action: { clientEventId: "e2", occurredAt: at, kind: "award", statKey: "INT", xp: 100 } },
  ];
  expect(parseBackup(JSON.stringify(old)).outbox).toEqual([{ seq: 1, clientEventId: eventId,
    intent: { clientEventId: eventId, occurredAt: at, kind: "focus_complete", statKey: "INT", durationMinutes: 25 } }]);
});

it("reads a file from before tempo and items belonged to the character", async () => {
  const old = JSON.parse(JSON.stringify(await createBackup(memoryStorage())));
  for (const key of ["tempoMode", "mysterySeeds", "hubTickets"]) delete old.snapshot.profile[key];
  old.plan.tempo = "recovery";
  const backup = parseBackup(JSON.stringify(old));
  expect(backup.plan).not.toHaveProperty("tempo");
  await restoreBackup(backup, memoryStorage());
  await useStore.getState().load(newProfile(at));
  expect(useStore.getState().engine!.profile).toMatchObject({ tempoMode: "recovery", mysterySeeds: 0, hubTickets: 0 });
  expect(useStore.getState().pending.map(({ kind }) => kind)).toEqual(["focus_complete", "tempo_change"]);
});

it("keeps every kind of waiting action", async () => {
  const { saved, setEngine } = useStore.getState();
  await setEngine({ ...saved!, profile: { ...saved!.profile, level: 3, mysterySeeds: 1,
    stats: { ...saved!.profile.stats, WIS: { ...saved!.profile.stats.WIS, value: 3.4, rankCeiling: 4 } } } });
  act({ kind: "tempo_change", tempoMode: "sprint" }, new Date(at));
  act({ kind: "rest_day_activate", day: at.slice(0, 10) }, new Date(at));
  act({ kind: "seed_plant" }, new Date(at));
  act({ kind: "focus_abandon" }, new Date(at));
  await vi.waitFor(async () => { expect(await db.syncOutbox.count()).toBe(5); });
  const { outbox } = await createBackup(memoryStorage());
  expect(parseBackup(JSON.stringify(await createBackup(memoryStorage()))).outbox).toEqual(outbox);
});

it("disconnects the account, because the restored character can differ from the account's", async () => {
  await db.sync.put(link);
  const backup = await createBackup(memoryStorage());
  expect(JSON.stringify(backup)).not.toContain("a@example.com");
  await restoreBackup(backup, memoryStorage());
  expect(await db.sync.count()).toBe(0);
});

it("puts the previous data back when a restore fails half way", async () => {
  await db.sync.put(link);
  const local = memoryStorage({ "lifeos-garden-biome": "lake" });
  const before = await createBackup(local, new Date(at));
  const incoming = structuredClone(before);
  incoming.snapshot = null;
  incoming.plan = null;
  vi.spyOn(vaultDb.prefs, "put").mockRejectedValueOnce(new Error("disk full"));
  await expect(restoreBackup(incoming, local)).rejects.toThrow("disk full");
  expect(await createBackup(local, new Date(at))).toEqual(before);
  expect(await db.sync.get("main")).toEqual(link);
});
