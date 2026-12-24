import { expect, test } from 'vitest';
import vectors from '../../../spec/core-engine-vectors.json';
import { applyAction, deriveCombatStats, initialState, rust, STAT_KEYS } from './index';
import type { Action, MaintenancePlan, Profile, StatKey } from './index';

const catalog = new Map([25, 100, 125, 200, 399, 400].map(xp => [`test-${xp}`, xp]));
for (const vector of vectors) {
  test(vector.id, () => {
    const original = structuredClone(vector.initialProfile);
    let state = initialState(vector.initialProfile as unknown as Profile);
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
    const { evaluateAt } = vector.context ?? {};
    const profile = evaluateAt ? rust(state.profile, vector.weeklyPlan as MaintenancePlan, Date.parse(evaluateAt)) : state.profile;
    const { stats, level, peakLevel, mana, comebackPact } = profile;
    const projected = Object.fromEntries(STAT_KEYS.map(key => {
      const { value, xp, rankCeiling, rankLocked } = stats[key];
      return [key, { value, xp, rankCeiling, rankLocked }];
    }));
    expect({ stats: projected, level, peakLevel, mana, comebackActive: comebackPact?.active ?? false,
      combatStats: deriveCombatStats(stats) }).toEqual(vector.expected);
    expect(vector.initialProfile).toEqual(original);
  });
}

test('an award that pays nothing does not use up a micro slot', () => {
  const tick = (id: string): Action => ({ kind: 'award', statKey: 'STR', xp: 20, micro: true, occurredAt: '2026-12-03T12:00:00Z', clientEventId: id });
  const spent = initialState(vectors[0].initialProfile as unknown as Profile);
  spent.days.set('2026-12-03', { credited: 1800, raw: {}, micro: {} });
  expect(applyAction(spent, tick('1')).days.get('2026-12-03')?.micro.STR).toBe(0);
});
