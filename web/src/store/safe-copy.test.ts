import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { initialState, newProfile } from "../core-engine";
import { LOCAL_ACCOUNT, vaultDb } from "../ui/vault/storage";
import { createBackup } from "./backup";
import { usePlanStore } from "./plan";
import { copyKeeper, restoreLost } from "./safe-copy";
import { db, useStore } from "./store";

const at = "2026-01-07T03:00:00.000Z";
const [a, b] = ["lifeos-copy-a.json", "lifeos-copy-b.json"];
const garden = (note: string) => JSON.stringify({ state: { duration: 25, target: "INT", session: null, history: [{ status: "grown", note }] } });
function memory(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map, getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); }, removeItem: (key: string) => { map.delete(key); },
  };
}
function phone(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return { map, read: async (name: string) => map.get(name) ?? null, write: async (name: string, text: string) => { map.set(name, text); } };
}
const wipe = () => Promise.all([...db.tables, ...vaultDb.tables].map((table) => table.clear()));
const copy = async (note: string, time: string) => JSON.stringify(await createBackup(memory({ "lifeos-focus": garden(note) }), new Date(time)));

beforeEach(async () => {
  await wipe();
  usePlanStore.setState({ plan: null });
  await usePlanStore.getState().load();
  usePlanStore.getState().setPlayer({ name: "An" });
  await usePlanStore.getState().save();
  await useStore.getState().setEngine(initialState(newProfile(at)));
  await vaultDb.plain.put({ data: { goals: ["x"] }, rev: "r1" }, [LOCAL_ACCOUNT, "soul_chronicle"]);
});

it("puts everything back from the newest copy when the phone has cleared the storage", async () => {
  const files = phone({ [a]: await copy("old", "2026-01-08"), [b]: await copy("new", "2026-01-09") });
  await wipe();
  const local = memory();
  expect(await restoreLost(files, local)).toBe(0); // The older one is written over next.
  expect(local.map.get("lifeos-focus")).toBe(garden("new"));
  expect((await db.plan.get("main"))?.playerName).toBe("An");
  expect(await db.snapshot.get("main")).toBeDefined();
  expect(await vaultDb.plain.count()).toBe(1);
});

it("puts back the garden alone, or everything but the garden", async () => {
  const files = phone({ [a]: await copy("copy", "2026-01-08") });
  await db.plan.update("main", { playerName: "Binh" });
  const local = memory();
  await restoreLost(files, local);
  expect(local.map.get("lifeos-focus")).toBe(garden("copy"));
  expect((await db.plan.get("main"))?.playerName).toBe("Binh");

  await wipe();
  const later = memory({ "lifeos-focus": garden("later") });
  await restoreLost(files, later);
  expect(later.map.get("lifeos-focus")).toBe(garden("later"));
  expect((await db.plan.get("main"))?.playerName).toBe("An");
});

it("leaves what is here alone, even when the copy is newer", async () => {
  const files = phone({ [a]: await copy("copy", "2030-01-08") }), local = memory({ "lifeos-focus": garden("here") });
  await db.plan.update("main", { playerName: "Binh" });
  expect(await restoreLost(files, local)).toBe(1);
  expect(local.map.get("lifeos-focus")).toBe(garden("here"));
  expect((await db.plan.get("main"))?.playerName).toBe("Binh");
});

it("uses the other copy when one was cut off", async () => {
  const whole = await copy("whole", "2026-01-08"), files = phone({ [a]: whole, [b]: (await copy("cut", "2026-01-09")).slice(0, 300) });
  await wipe();
  const local = memory();
  expect(await restoreLost(files, local)).toBe(1);
  expect(local.map.get("lifeos-focus")).toBe(garden("whole"));
});

it("writes to the two files in turn, only after a change, and never without a character", async () => {
  const files = phone(), local = memory({ "lifeos-focus": garden("one") }), keep = copyKeeper(files, 0, local);
  await keep();
  await keep();
  expect([...files.map.keys()]).toEqual([a]);
  local.setItem("lifeos-focus", garden("two"));
  await keep();
  expect(files.map.get(a)).toContain("one");
  expect(files.map.get(b)).toContain("two");
  const before = [...files.map];
  await wipe();
  await keep();
  expect([...files.map]).toEqual(before);
});

it("tries again after a copy that failed, and keeps the good one", async () => {
  const files = phone(), local = memory({ "lifeos-focus": garden("one") });
  let full = false;
  const keep = copyKeeper({ ...files, write: async (name, text) => { if (full) throw new Error("full"); await files.write(name, text); } }, 0, local);
  await keep();
  local.setItem("lifeos-focus", garden("two"));
  full = true;
  await keep();
  expect([...files.map.keys()]).toEqual([a]);
  full = false;
  await keep();
  expect(files.map.get(b)).toContain("two");
});
