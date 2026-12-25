import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePartyStore, type Party } from "./party";
import { bossNow, expectedHit, expectedLoss, openChest, playRound, startFight, useRaidStore, watchRaid, type RaidFight } from "./raid";
import { useSync } from "./syncWorker";

const hour = 3_600_000, start = Date.parse("2027-02-10T10:00:00Z"), ends = "2027-02-15T00:00:00Z";
const combat = { hp: 100, physAtk: 100, magicAtk: 120, critPct: 10, evasionPct: 10, resist: 25, auraPct: 2, ultimatePct: 20 };
const fight: RaidFight = { level: 1, combat, friends: 0, round: 1, hp: 100, gauge: 0, damage: 0, next: "claw" };
/** The server's clock is an hour behind this device. */
const reply = (more = {}) => ({ now: new Date(Date.now() - hour).toISOString(), ends, boss: { level: 1, hp: 2700, maxHp: 2700 }, fightsLeft: 1, fight: null, chest: false, ...more });
const party = (hp: number, more: Partial<Party> = {}): Party => ({ code: "ABC", me: "me", streak: 0, members: [], boss: { level: 1, hp, maxHp: 2700, ends }, ...more });

let answer: (path: string, body: unknown) => [status: number, reply?: unknown];
let calls: [path: string, body?: unknown][], stop: () => void;
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ now: start });
  calls = [];
  answer = () => [200, reply()];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1/hub/raid", ""), body = init?.body && JSON.parse(init.body as string);
    calls.push(body ? [path, body] : [path]);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const [status, data] = answer(path, body);
    if (status === 0) throw new TypeError("network");
    return new Response(JSON.stringify(data ?? null), { status });
  });
  usePartyStore.setState({ party: party(2700) });
  useSync.setState({ link: null });
  stop = watchRaid();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("knows what a move is worth against what the wyrm does next", () => {
  const against = (next: RaidFight["next"], more = {}) => { const now = { ...fight, next, ...more }; return [expectedHit(now, "strike"), expectedHit(now, "spell"), expectedHit(now, "guard"), expectedHit(now, "ultimate"), expectedLoss(now)]; };
  expect(against("claw")).toEqual([100, 120, 0, 360, 32]);
  expect(against("breath")).toEqual([100, 120, 0, 360, 24]);
  expect(against("scales")).toEqual([50, 120, 0, 360, 0]);
  expect(against("ward")).toEqual([100, 60, 0, 360, 0]);
  expect(against("open", { friends: 5 })).toEqual([165, 198, 0, 594, 0]);
  expect(expectedLoss({ ...fight, level: 10 })).toBe(140);
});

it("shows the raid, and the time left whatever the clocks say", async () => {
  expect(useRaidStore.getState()).toMatchObject({ raid: undefined, busy: false, failed: false });
  await wait(100);
  expect(useRaidStore.getState().raid).toEqual({ boss: { level: 1, hp: 2700, maxHp: 2700 }, ends, endsAt: Date.parse(ends) + hour, fightsLeft: 1, fight: null, chest: false });
});

it("takes a friend's hit from the party, but only from the same week", async () => {
  await wait(100);
  const raid = useRaidStore.getState().raid!;
  expect(bossNow(raid, party(1200))?.hp).toBe(1200);
  expect(bossNow({ ...raid, boss: { ...raid.boss!, hp: 900 } }, party(1200))?.hp).toBe(900);
  expect(bossNow(raid, party(0, { boss: { level: 1, hp: 0, maxHp: 2700, ends: "2027-02-08T00:00:00Z" } }))?.hp).toBe(2700);
  expect(bossNow(raid, undefined)?.hp).toBe(2700);
  expect(bossNow({ ...raid, boss: null }, party(1200))).toBeNull();
});

it("plays a round once, however often the player clicks", async () => {
  answer = (path) => [200, reply({ fight: path === "/turn" ? { ...fight, round: 2 } : fight })];
  await wait(100);
  void startFight();
  await wait(100);
  void playRound("strike");
  void playRound("spell");
  expect(useRaidStore.getState().busy).toBe(true);
  await wait(100);
  expect(calls).toEqual([[""], ["/start", {}], ["/turn", { move: "strike", round: 1 }]]);
  expect(useRaidStore.getState()).toMatchObject({ busy: false, raid: { fight: { round: 2 } } });
});

it("asks for the same round again when the answer got lost", async () => {
  answer = () => [200, reply({ fight })];
  await wait(100);
  answer = () => [0];
  void playRound("strike");
  await wait(100);
  expect(useRaidStore.getState()).toMatchObject({ busy: false, failed: true, raid: { fight: { round: 1 } } });
  answer = () => [200, reply({ fight: { ...fight, round: 2 } })];
  void playRound("guard");
  await wait(100);
  expect(calls.at(-1)).toEqual(["/turn", { move: "guard", round: 1 }]);
  expect(useRaidStore.getState()).toMatchObject({ failed: false, raid: { fight: { round: 2 } } });
});

it("looks again when the server refuses, because something happened elsewhere", async () => {
  await wait(100);
  answer = (path) => path === "/start" ? [409] : [200, reply({ boss: { level: 1, hp: 0, maxHp: 2700 }, chest: true })];
  const started = startFight();
  await wait(200);
  expect(await started).toBe(false);
  expect(useRaidStore.getState()).toMatchObject({ busy: false, failed: false, raid: { chest: true } });
  const opened = openChest();
  await wait(100);
  expect(await opened).toBe(true);
});

it("looks again after a sync, in another party, after the last hit and in a new week", async () => {
  await wait(100);
  const count = async (change: () => void, ms = 100) => { calls = []; change(); await wait(ms); return calls.length; };
  const link = { id: "main" as const, account: { id: "1", email: "an@example.com" }, signedIn: true, lastSyncAt: null, rejected: [] };
  expect(await count(() => useSync.setState({ link: { ...link, lastSyncAt: "2027-02-10T10:00:00Z" } }))).toBe(1);
  expect(await count(() => usePartyStore.setState({ party: party(1200) }))).toBe(0);
  expect(await count(() => usePartyStore.setState({ party: party(0) }))).toBe(1);
  expect(await count(() => usePartyStore.setState({ party: party(0, { code: "XYZ" }) }))).toBe(1);
  expect(await count(() => {}, 4 * 24 * hour)).toBe(0);
  answer = () => [200, reply({ ends: "2027-02-22T00:00:00Z" })];
  expect(await count(() => {}, 24 * hour)).toBe(1);
});

it("forgets everything when it leaves the screen, also an answer on its way", async () => {
  await wait(50);
  stop();
  await wait(100);
  expect(useRaidStore.getState().raid).toBeUndefined();
});

it("does not take a strange answer for a raid", async () => {
  answer = () => [200, { hello: "captive portal" }];
  await wait(100);
  expect(useRaidStore.getState()).toMatchObject({ raid: undefined, failed: true });
});
