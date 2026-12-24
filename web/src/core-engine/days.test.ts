import { expect, test } from "vitest";
import vectors from "../../../spec/day-vectors.json";
import { initialState, pactWaits, settle, STAT_KEYS, type EngineState, type StatEntry } from "./index";
import { applyIntent, toAction, type Intent } from "./intents";

type Start = Partial<Omit<typeof vectors.start, "each">> & {
  each?: Partial<StatEntry>; stats?: Record<string, Partial<StatEntry>>; days?: Record<string, object>; comebackPact?: object;
};
interface Case {
  id: string; start?: Start; until?: string;
  intents?: ({ occurredAt: string; refused?: string } & Record<string, unknown>)[];
  expected: Omit<Start, "each" | "days"> & { restDays?: string[] };
}
const shared = ["level", "mana", "mysterySeeds", "hubTickets", "tempoMode"] as const;
const pick = <K extends string>(from: object, keys: readonly K[]) => Object.fromEntries(keys.map((key) => [key, (from as Record<K, unknown>)[key]]));

function begin({ each, stats, days, ...start }: Start): EngineState {
  const { each: usual, ...defaults } = vectors.start;
  const { maintenanceDay, ...profile } = { ...defaults, ...start };
  const state = initialState({
    comebackPact: null, ...profile, peakLevel: profile.level,
    stats: Object.fromEntries(STAT_KEYS.map((key) => [key, { ...usual, ...each, ...stats?.[key] }])),
  } as unknown as EngineState["profile"]);
  for (const [day, entry] of Object.entries(days ?? {})) state.days.set(day, { credited: 0, raw: {}, micro: {}, ...entry });
  return { ...state, maintenanceDay };
}

for (const { id, start = {}, intents = [], until, expected } of vectors.cases as unknown as Case[]) {
  test(`days: ${id}`, () => {
    const first = begin(start);
    let state = first;
    intents.forEach(({ refused, ...rest }, n) => {
      const intent = { clientEventId: String(n), ...rest } as unknown as Intent;
      const action = toAction(intent, settle(state, intent.occurredAt));
      expect(typeof action === "string" ? action : undefined, `intent ${n}`).toBe(refused);
      const next = applyIntent(state, intent);
      expect(next === state, `intent ${n} leaves the state as it is`).toBe(Boolean(refused));
      state = next;
    });
    // The screens close days for every look at the character. That must not change the outcome.
    if (until) {
      const early = settle(state, new Date(Date.parse(until) - 86_400_000).toISOString());
      state = settle(state, until);
      expect(settle(early, until)).toEqual(state);
    }
    const { comebackPact: pact, stats, peakLevel } = state.profile;
    const facts = ["value", "xp", "rankCeiling", "rankLocked", "rustState"] as const;
    expect({
      ...pick(state.profile, shared), maintenanceDay: state.maintenanceDay, stats: Object.fromEntries(STAT_KEYS.map((key) => [key, pick(stats[key], facts)])),
      comebackPact: pact && { targetLevel: pact.targetLevel, expiresAt: new Date(pact.expiresAt).toISOString().replace(".000", ""), waiting: pactWaits(state.profile) },
      restDays: [...state.days].filter(([, day]) => day.rest).map(([day]) => day),
    }).toEqual({
      ...pick(first.profile, shared), comebackPact: null, restDays: [], ...expected,
      stats: Object.fromEntries(STAT_KEYS.map((key) => [key, pick({ ...first.profile.stats[key], ...expected.stats?.[key] }, facts)])),
    });
    expect(peakLevel).toBe(first.profile.peakLevel);
  });
}
