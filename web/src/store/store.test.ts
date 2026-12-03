import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { STAT_KEYS, type Profile } from "../core-engine";
import { db, useStore } from "./store";
import { toRow } from "./db";
import { flushOutbox } from "./syncWorker";

const stat = { value: 1, xp: 0, rankCeiling: 3, rankLocked: false, lastActiveAt: "2026-01-01T00:00:00Z", rustState: "active" as const };
const profile = (): Profile => ({
  stats: Object.fromEntries(STAT_KEYS.map(k => [k, { ...stat }])) as Profile["stats"],
  level: 1, peakLevel: 1, mana: 0, comebackPact: null,
});
const act = (id: string) => ({ clientEventId: id, occurredAt: "2026-01-02T00:00:00Z", kind: "award" as const, statKey: "STR" as const, xp: 50 });

beforeEach(async () => {
  await db.snapshot.clear(); await db.syncOutbox.clear();
  await useStore.getState().load(profile());
});

it("dispatch updates memory, persists snapshot and outbox, dedupes", async () => {
  await useStore.getState().dispatch(act("a"));
  await useStore.getState().dispatch(act("a"));
  expect(useStore.getState().engine!.profile.stats.STR.xp).toBe(50);
  expect(await db.syncOutbox.count()).toBe(1);
  await useStore.getState().load(profile()); // reload from IDB
  expect(useStore.getState().engine!.profile.stats.STR.xp).toBe(50);
});

it("flush confirmed clears outbox and sends cookie auth only", async () => {
  await useStore.getState().dispatch(act("a"));
  const f = vi.fn(async () => new Response(JSON.stringify({ status: "confirmed" })));
  await flushOutbox(f as unknown as typeof fetch);
  expect(await db.syncOutbox.count()).toBe(0);
  expect((f.mock.calls[0] as unknown[])[1]).toMatchObject({ credentials: "include" });
});

it("flush reconciled rebases pending actions on server snapshot", async () => {
  await useStore.getState().dispatch(act("a"));
  await useStore.getState().dispatch(act("b"));
  const server = toRow({ ...useStore.getState().engine!, seen: new Set(["a"]) });
  server.profile = profile(); server.days = [];
  const f = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ status: "reconciled", snapshot: server })))
    .mockResolvedValue(new Response("x", { status: 500 }));
  await flushOutbox(f as unknown as typeof fetch);
  expect(await db.syncOutbox.count()).toBe(1);
  expect(useStore.getState().engine!.profile.stats.STR.xp).toBe(50); // only b replayed
});

it("network failure keeps item queued", async () => {
  await useStore.getState().dispatch(act("a"));
  await flushOutbox((async () => { throw new Error("offline"); }) as typeof fetch);
  expect(await db.syncOutbox.count()).toBe(1);
});

it("IDB holds no token-like data", async () => {
  await useStore.getState().dispatch(act("a"));
  const dump = JSON.stringify([await db.snapshot.toArray(), await db.syncOutbox.toArray()]);
  expect(dump).not.toMatch(/token|authorization|bearer|jwt/i);
});
