import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { LOCAL_ACCOUNT, vaultDb } from "../ui/vault/storage";
import { createVault, createVaultSession } from "../vault";
import { createBackup, parseBackup, restoreBackup } from "./backup";
import { usePlanStore } from "./plan";
import { db, useStore } from "./store";

const at = "2026-01-07T03:00:00.000Z";
function memoryStorage(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}
const wipe = () => Promise.all([...db.tables, ...vaultDb.tables].map((table) => table.clear()));

beforeEach(async () => {
  await wipe();
  usePlanStore.setState({ plan: null });
  await usePlanStore.getState().load();
  usePlanStore.getState().setPlayer({ name: " An ", focusAxes: ["STR", "WIS", "SOUL"] });
  usePlanStore.getState().logFocus(50, new Date(at));
  await usePlanStore.getState().save();
  await useStore.getState().setEngine(initialState(newProfile(at)));
  await useStore.getState().dispatch({ clientEventId: "e1", occurredAt: at, kind: "award", statKey: "INT", xp: 150 });
  await vaultDb.plain.put({ data: { goals: ["x"] }, rev: "r1" }, [LOCAL_ACCOUNT, "soul_chronicle"]);
  await vaultDb.prefs.put({ disabled: true }, LOCAL_ACCOUNT);
});

it("round-trips every store through a JSON file onto an empty device", async () => {
  const backup = await createBackup(memoryStorage({ "lifeos:theme": "solo-dark", "lifeos-ai-assist": "{}", other: "x" }));
  expect(backup.local).toEqual({ "lifeos:theme": "solo-dark" });
  expect(backup.plan).toMatchObject({ playerName: "An", focusAxes: ["STR", "WIS", "SOUL"] });
  const file = JSON.stringify(backup);
  await wipe();
  const target = memoryStorage({ "lifeos-focus": "old" });
  await restoreBackup(parseBackup(file), target);
  expect([...target.map]).toEqual([["lifeos:theme", "solo-dark"]]);
  expect(await createBackup(target, new Date(backup.exportedAt))).toEqual(JSON.parse(file));
  useStore.setState({ engine: null });
  await useStore.getState().load(newProfile(at));
  expect(useStore.getState()).toMatchObject({ fresh: false, engine: { profile: { stats: { INT: { value: 1.1, xp: 50 } } } } });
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
  expect(() => parseBackup(JSON.stringify(good))).not.toThrow();
  const broken: ((b: typeof good) => void)[] = [
    (b) => { b.version = 2; },
    (b) => { b.snapshot.profile.stats.STR.value = 99; },
    (b) => { delete b.snapshot.profile.stats.SOUL; },
    (b) => { b.plan.quests = {}; },
    (b) => { b.vault.plain[0].scope = "other"; },
    (b) => { b.local["lifeos-focus"] = JSON.stringify({ state: { forest: [{ seed: 1, species: "palm" }] } }); },
  ];
  for (const change of broken) {
    const copy = structuredClone(good);
    change(copy);
    expect(() => parseBackup(JSON.stringify(copy)), String(change)).toThrow();
  }
  expect(() => parseBackup("not json")).toThrow();
});

it("puts the previous data back when a restore fails half way", async () => {
  const local = memoryStorage({ "lifeos:theme": "solo-dark" });
  const before = await createBackup(local, new Date(at));
  const incoming = structuredClone(before);
  incoming.snapshot = null;
  incoming.plan = null;
  vi.spyOn(vaultDb.prefs, "put").mockRejectedValueOnce(new Error("disk full"));
  await expect(restoreBackup(incoming, local)).rejects.toThrow("disk full");
  expect(await createBackup(local, new Date(at))).toEqual(before);
});
