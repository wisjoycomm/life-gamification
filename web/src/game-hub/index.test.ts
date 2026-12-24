import { describe, expect, it, vi } from "vitest";
import { buildSnapshot, completeRun, createHostBridge, parseRunResult, startRun } from ".";
import { STAT_KEYS } from "../core-engine";

const entry = { value: 10, xp: 0, rankCeiling: 100, rankLocked: false, lastActiveAt: "", rustState: "active" as const };
const profile = {
  stats: Object.fromEntries(STAT_KEYS.map((k) => [k, entry])) as never, level: 3, peakLevel: 3, mana: 5, comebackPact: null,
  tempoMode: "normal" as const, mysterySeeds: 0, hubTickets: 0,
};
const snap = buildSnapshot(profile, { shards: 7, themeId: "paper", runToken: "tok" });
const good = { runToken: "tok", gameId: "g", outcome: "win", score: 1, durationMs: 1000 };

function setup() {
  const win = { postMessage: vi.fn() };
  let fn: (e: never) => void = () => {};
  const target = { addEventListener: (_: string, f: never) => (fn = f), removeEventListener: vi.fn() };
  const onResult = vi.fn();
  createHostBridge({ frame: { contentWindow: win }, target: target as never, snapshot: snap, onResult });
  return { win, send: (e: object) => fn(e as never), onResult };
}

describe("game-hub", () => {
  it("snapshot is plain data with 8 stats and combat stats", () => {
    expect(snap.stats.STR).toBe(10);
    expect(snap.combatStats.hp).toBeGreaterThan(0);
    expect(snap.runToken).toBe("tok");
  });
  it("replies init on ready from trusted frame only", () => {
    const { win, send } = setup();
    send({ origin: "null", source: {}, data: { type: "ready" } });
    send({ origin: "https://evil.com", source: win, data: { type: "ready" } });
    expect(win.postMessage).not.toHaveBeenCalled();
    send({ origin: "null", source: win, data: { type: "ready" } });
    expect(win.postMessage).toHaveBeenCalledWith({ type: "init", snapshot: snap }, "*");
  });
  it("accepts a valid result once; rejects wrong token / bad shape", () => {
    const { win, send, onResult } = setup();
    const m = (result: unknown) => send({ origin: "null", source: win, data: { type: "result", result } });
    m({ ...good, runToken: "other" });
    m({ ...good, score: -1 });
    m({ ...good, outcome: "cheat" });
    m({ ...good, statChecksPassed: ["XYZ"] });
    expect(onResult).not.toHaveBeenCalled();
    m({ ...good, extra: "dropped" });
    m(good);
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith(good);
  });
  it("parseRunResult rejects non-objects", () => {
    expect(parseRunResult(null, "tok")).toBeNull();
    expect(parseRunResult("x", "tok")).toBeNull();
  });
  it("startRun/completeRun call the hub endpoints", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ runToken: "t2" }) }));
    expect(await startRun("g", f as never)).toBe("t2");
    await completeRun(good as never, f as never);
    expect(f.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["/api/v1/hub/runs/start", "/api/v1/hub/runs/complete"]);
    const bad = vi.fn(async () => ({ ok: false, status: 402, json: async () => ({}) }));
    await expect(startRun("g", bad as never)).rejects.toThrow("402");
  });
});
