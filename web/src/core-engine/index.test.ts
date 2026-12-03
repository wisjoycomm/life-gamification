import { expect, test } from 'vitest';
import vectors from '../../../spec/core-engine-vectors.json';
import { applyAction, applyDecay, deriveCombatStats, initialState, reconcile, STAT_KEYS } from './index';
import type { Action, MaintenancePlan, Profile, StatKey } from './index';

const catalog = new Map([25, 100, 125, 200, 399, 400].map(xp => [`test-${xp}`, xp]));
for (const vector of vectors) {
  test(vector.id, () => {
    const original = structuredClone(vector.initialProfile);
    let state = initialState(vector.initialProfile as Profile);
    for (const intent of vector.intents) {
      const key = intent.statKey as StatKey;
      let action: Action;
      if ('questId' in intent && typeof intent.questId === 'string' && intent.kind === 'quest_complete' && catalog.has(intent.questId)) {
        action = { ...intent, kind: 'award', statKey: key, xp: catalog.get(intent.questId)!, micro: intent.questId === 'test-25' };
      } else if ('sessionId' in intent && intent.kind === 'rank_up_attempt' && key === 'STR' && intent.sessionId === 'test-pass') {
        action = { ...intent, kind: 'passedTrial', statKey: key };
      } else if ('skillId' in intent && intent.kind === 'prof_practice' && intent.skillId === 'test-skill-1' && vector.context?.postPracticeMasteries) {
        action = { ...intent, kind: 'practice', masteries: vector.context.postPracticeMasteries };
      } else throw new Error(`Unresolved fixture intent: ${intent.clientEventId}`);
      state = applyAction(state, action);
    }
    if (vector.context?.evaluateAt) state = applyDecay(state, vector.weeklyPlan as MaintenancePlan, vector.context.evaluateAt);
    const { stats, level, peakLevel, mana, comebackPact } = state.profile;
    const projected = Object.fromEntries(STAT_KEYS.map(key => {
      const { value, xp, rankCeiling, rankLocked } = stats[key];
      return [key, { value, xp, rankCeiling, rankLocked }];
    }));
    expect({ stats: projected, level, peakLevel, mana, comebackActive: comebackPact?.active ?? false,
      combatStats: deriveCombatStats(stats) }).toEqual(vector.expected);
    expect(vector.initialProfile).toEqual(original);
  });
}

test('reconcile skips acknowledged events and starts a new UTC budget at midnight', () => {
  const snapshot = initialState(vectors[0].initialProfile as Profile);
  const award: Action = { kind: 'award', statKey: 'STR', xp: 400, occurredAt: '2026-12-03T23:59:59Z', clientEventId: '1' };
  const confirmed = applyAction(snapshot, award);
  const replay = reconcile(confirmed, [award, { ...award, occurredAt: '2026-12-03T19:00:00-05:00', clientEventId: '2' }]);
  expect(replay.profile.stats.STR.value).toBe(1.8);
  expect(confirmed.profile.stats.STR.value).toBe(1.4);
});
