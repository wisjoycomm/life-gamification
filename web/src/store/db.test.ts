import "fake-indexeddb/auto";
import Dexie from "dexie";
import { expect, it } from "vitest";
import { applyAction, initialState, newProfile, type Action } from "../core-engine";
import { applyIntent } from "../core-engine/intents";
import { calculateActionXp } from "../core-engine/scoring";
import { fromRow, LifeDB, upgradeOutbox } from "./db";
import type { Plan } from "./plan";

const at = (minute: number) => `2026-01-02T10:${String(minute).padStart(2, "0")}:00.000Z`;
const plan = {
  id: "main",
  dailyCompletions: { "2026-01-02": [
    { questId: "2026-01-02:STR:str-start:0", statKey: "STR", slot: "axis", proofType: "timer_output", xpAwarded: 90, completedAt: at(1) },
    { questId: "2026-01-02:WIS:wis-vow:0", statKey: "WIS", slot: "axis", proofType: "quiz_rubric", xpAwarded: 91, rubricScore: 90, completedAt: at(2) },
  ] },
} as unknown as Plan;
const soulXp = calculateActionXp({ tier: "standard", proofType: "quiz_rubric", statValue: 1, quality: 0.82 }).rawXp;
const actions: Action[] = [
  { clientEventId: "quest", occurredAt: at(1), kind: "award", statKey: "STR", xp: 90, micro: false },
  { clientEventId: "answer", occurredAt: at(2), kind: "award", statKey: "WIS", xp: 91, micro: false },
  { clientEventId: "focus", occurredAt: at(3), kind: "award", statKey: "PROF", xp: 360 },
  { clientEventId: "soul", occurredAt: at(4), kind: "award", statKey: "SOUL", xp: soulXp, micro: false },
  { clientEventId: "trial", occurredAt: at(5), kind: "passedTrial", statKey: "PROF" },
  { clientEventId: "unknown", occurredAt: at(6), kind: "award", statKey: "CHA", xp: 33 },
];

it("turns queued rewards of an older version into what the player did, worth the same XP", async () => {
  const old = new Dexie("upgrade-test");
  old.version(1).stores({ snapshot: "id", syncOutbox: "++seq, &clientEventId" });
  old.version(2).stores({ plan: "id" });
  await old.table("plan").put(plan);
  await old.table("syncOutbox").bulkAdd(actions.map((action) => ({ clientEventId: action.clientEventId, action })));
  old.close();

  const db = new LifeDB("upgrade-test");
  const rows = await db.syncOutbox.orderBy("seq").toArray();
  expect(rows.map(({ seq, clientEventId, intent }) => [seq, clientEventId, intent.kind])).toEqual([
    [1, "quest", "quest_complete"], [2, "answer", "quest_complete"], [3, "focus", "focus_complete"],
    [4, "soul", "soul_step_meta"], [5, "trial", "rank_up_attempt"],
  ]);
  const start = newProfile(at(0));
  Object.assign(start.stats.PROF, { value: 1.7 }); // The focus session reaches the ceiling.
  // The ceiling rose by itself there, so the old trial has nothing left to do.
  const before = actions.slice(0, 4).reduce(applyAction, initialState(start));
  const after = rows.reduce((state, { intent }) => applyIntent(state, intent), initialState(start));
  expect(after.profile).toEqual(before.profile);
  expect(after.profile.stats.PROF).toMatchObject({ value: 2, rankCeiling: 3, rankLocked: false });
  expect(await db.sync.count()).toBe(0);
  await db.delete();
});

it("leaves rows of the current format alone", () => {
  const row = { seq: 7, clientEventId: "a", intent: { clientEventId: "a", occurredAt: at(0), kind: "soul_step_meta", score: 80 } } as const;
  expect(upgradeOutbox([row], null)).toEqual([row]);
});

it.each([["sprint", true, ["tempo_change"]], ["normal", true, []], ["sprint", false, []]] as const)(
  "moves the tempo %s from the plan to the character (saved: %s)", async (tempo, saved, kinds) => {
    const old = new Dexie("tempo-test");
    old.version(3).stores({ snapshot: "id", syncOutbox: "++seq, &clientEventId", plan: "id", sync: "id" });
    await old.table("plan").put({ id: "main", tempo, logs: [] });
    const { tempoMode, mysterySeeds, hubTickets, ...profile } = newProfile(at(0));
    if (saved) await old.table("snapshot").put({ id: "main", profile, days: [], seen: [], maintenanceDay: "" });
    old.close();

    const db = new LifeDB("tempo-test");
    const rows = await db.syncOutbox.toArray();
    expect(rows.map(({ intent }) => intent.kind)).toEqual(kinds);
    expect(await db.plan.get("main")).toEqual({ id: "main", logs: [] });
    const row = await db.snapshot.get("main");
    if (row) {
      const start = fromRow(row);
      expect(start.profile).toEqual(newProfile(at(0)));
      expect(rows.reduce((state, { intent }) => applyIntent(state, intent), start).profile.tempoMode).toBe(tempo);
    }
    await db.delete();
  });
