import { expect, test } from "vitest";
import vectors from "../../../spec/intent-vectors.json";
import { initialState, newProfile, STAT_KEYS, type Profile } from "./index";
import { applyIntent, replay, toAction, type Intent } from "./intents";
import { generateDailyDeck, MYSTERY_CARD_CATALOG, QUEST_CATALOG } from "./quest-generator";

const at = "2026-12-24T12:00:00Z";
function profileAt(value: number, rankLocked = false): Profile {
  const profile = newProfile(at);
  for (const key of STAT_KEYS) Object.assign(profile.stats[key], { value, rankCeiling: Math.floor(value) + 1, rankLocked });
  return profile;
}

for (const vector of vectors) {
  test(`reward: ${vector.id}`, () => {
    const intent = { clientEventId: "1", occurredAt: at, ...vector.intent } as unknown as Intent;
    const action = toAction(intent, initialState(profileAt(vector.value, vector.locked)));
    if (typeof action === "string") expect({ rejected: action }).toEqual(vector.expected);
    else if (action.kind === "award") {
      const { statKey, xp, micro, minutes, gift } = action;
      expect({ statKey, xp, micro, minutes, item: gift?.item }).toEqual(vector.expected);
    } else expect(action).toMatchObject({ kind: "passedTrial", statKey: vector.expected.statKey });
  });
}

test("every quest the app can deal has a reward vector, so the server knows it too", () => {
  const covered = new Set(vectors.filter(({ expected }) => !("rejected" in expected)).map(({ intent }) => intent.questId?.replace(/^[^:]+:|:\d+$/g, "")));
  for (const stat of STAT_KEYS) for (const { code } of QUEST_CATALOG[stat]) expect(covered).toContain(`${stat}:${code}`);
  MYSTERY_CARD_CATALOG.forEach(({ statKey }, index) => expect(covered).toContain(`mystery:${statKey}:${index}`));
});

test("the XP shown on a dealt quest is the XP it pays", () => {
  const quota = { done: 0, target: 1 };
  for (const value of [1, 2.4, 3.7, 5.2]) for (let salt = 0; salt < 6; salt++) {
    const profile = profileAt(value);
    const deck = generateDailyDeck({
      profile, dayKey: "2026-12-24", tempo: "normal", salt,
      quotas: { physicalSessions: quota, focusMinutes: quota, friendTouchpoints: quota },
    });
    for (const quest of [...deck.allQuests, deck.mysteryCard]) {
      expect(toAction({ clientEventId: "1", occurredAt: at, kind: "quest_complete", questId: quest.id, proofType: quest.proofType, score: 100 }, initialState(profile)))
        .toMatchObject({ statKey: quest.statKey, xp: quest.expectedXp, micro: quest.micro, gift: quest.item && { item: quest.item } });
    }
  }
});

test("replay skips confirmed intents, uses the stat at that moment and starts a new budget at UTC midnight", () => {
  const focus = (clientEventId: string, occurredAt: string): Intent => ({ clientEventId, occurredAt, kind: "focus_complete", statKey: "INT", durationMinutes: 90 });
  const confirmed = applyIntent(initialState(newProfile(at)), focus("1", "2026-12-03T23:59:59Z"));
  const after = replay(confirmed, [focus("1", "2026-12-03T23:59:59Z"), focus("2", "2026-12-03T19:00:00-05:00")]);
  expect(after.profile.stats.INT).toMatchObject({ value: 1.7, xp: 20 });
  expect(confirmed.profile.stats.INT).toMatchObject({ value: 1.3, xp: 60 });
  // 90 XP per quest below 2.0 and 95 above it.
  const drill = (salt: number): Intent => ({ clientEventId: `d${salt}`, occurredAt: `2026-12-${String(4 + salt).padStart(2, "0")}T12:00:00Z`, kind: "quest_complete", questId: `2026-12-04:PROF:prof-drill:${salt}`, proofType: "timer_output" });
  const almost = initialState(profileAt(1.9));
  almost.profile.stats.PROF = { ...almost.profile.stats.PROF, xp: 10, rankCeiling: 3 };
  expect(replay(almost, [drill(0), drill(1)]).profile.stats.PROF).toMatchObject({ value: 2, xp: 95 });
});

test("an intent that earns nothing leaves the state as it is", () => {
  const state = initialState(newProfile(at));
  expect(applyIntent(state, { clientEventId: "1", occurredAt: at, kind: "rank_up_attempt", statKey: "STR", sessionId: "trial", score: 100 })).toBe(state);
});
