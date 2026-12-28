export const STAT_KEYS = ['STR', 'END', 'DEX', 'INT', 'WIS', 'PROF', 'CHA', 'SOUL'] as const;
export const MAX_STAT = 6;
export type StatKey = typeof STAT_KEYS[number];
export interface StatEntry {
  value: number; xp: number; rankCeiling: number; rankLocked: boolean;
  lastActiveAt: string; rustState: 'active' | 'warning' | 'rusty';
}
type Stats = Record<StatKey, StatEntry>;
export const TEMPO_MODES = ['normal', 'sprint', 'recovery'] as const;
export type TempoMode = typeof TEMPO_MODES[number];
/** What a Mystery Card can hold. A seed plants a rare tree, a ticket pays for one Hub run. */
export type Item = 'mysterySeeds' | 'hubTickets';
export interface Profile extends Record<Item, number> {
  stats: Stats; level: number; peakLevel: number; mana: number; tempoMode: TempoMode;
  comebackPact: { active: boolean; targetLevel: number; multiplier: number; expiresAt: string } | null;
}
/** A new Lv.1 character. Keep the numbers equal to the server's first profile (server/internal/api/player.go, load). */
export function newProfile(at: string): Profile {
  return {
    stats: Object.fromEntries(STAT_KEYS.map(key => [key, {
      value: 1, xp: 0, rankCeiling: 2, rankLocked: false, lastActiveAt: at, rustState: 'active',
    }])) as Stats,
    level: 1, peakLevel: 1, mana: 3, mysterySeeds: 0, hubTickets: 0, tempoMode: 'normal', comebackPact: null,
  };
}
/** One UTC day: what it already paid out and what the player set for it. */
interface Day {
  credited: number; raw: Partial<Record<StatKey, number>>; micro: Partial<Record<StatKey, number>>;
  /** Minutes of deep work. Missing on days saved before they were counted. */
  minutes?: number;
  /** A Rest Day: nothing rusts. `item`: its Mystery Card item was given. `lapse`: it already cost WIS. */
  rest?: boolean; item?: boolean; lapse?: boolean;
}
export function initialState<P extends Profile>(profile: P) {
  return { profile, days: new Map<string, Day>(), seen: new Set<string>(), maintenanceDay: '' };
}
export type EngineState<P extends Profile = Profile> = ReturnType<typeof initialState<P>>;
/** All XP ever counted, after the daily limits. */
export const creditedXp = ({ days }: Pick<EngineState, 'days'>) => [...days.values()].reduce((sum, day) => sum + day.credited, 0);
// Resolved by the trusted quest catalog, trial verifier or portfolio store, never client metadata.
export type Action = { clientEventId: string; occurredAt: string } & (
  /** `gift`: what a Mystery Card holds, and the day of that card. */
  | { kind: 'award'; statKey: StatKey; xp: number; micro?: boolean; minutes?: number; gift?: { item: Item; day: string } }
  | { kind: 'passedTrial'; statKey: StatKey }
  | { kind: 'practice'; masteries: readonly number[] }
  | { kind: 'tempo'; tempoMode: TempoMode }
  | { kind: 'rest'; day: string }
  | { kind: 'plant' }
  | { kind: 'lapse' }
);
const HOUR = 3_600_000, DAY = 24 * HOUR;
/** A day closes when it is over everywhere on Earth. Until then the player can still make it a Rest Day. */
const CLOSES_AFTER = 36 * HOUR;
/** Decay exists since this day. An account that gets an older history must not take anything for the time before. */
const DECAY_SINCE = '2026-12-24';
const tenths = (v: number) => Math.round(v * 10);
const threshold = (t: number) => t < 20 ? 100 : t < 30 ? 125 : t < 50 ? 150 : t < 80 ? 200 : 250;
function utcDay(at: string) {
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(at)) throw new RangeError('Timestamp needs a UTC offset');
  return new Date(at).toISOString().slice(0, 10);
}
export function computeLevel(stats: Stats) {
  const values = STAT_KEYS.map(k => tenths(stats[k].value));
  const sum = values.reduce((a,b) => a+b, 0);
  return Math.max(1, Math.min(Math.floor(Math.min(...values)/10), 2 + Math.floor((sum-180)/80)));
}
export function computeProf(masteries: readonly number[]) {
  if (masteries.some(m => !Number.isFinite(m) || m < 0 || m > 10)) throw new RangeError('Invalid mastery');
  const [a=0,b=0,c=0,...rest] = masteries.map(tenths).sort((x,y) => y-x);
  const breadth = Math.min(800, rest.reduce((s,m) => s+3*m, 0));
  return Math.min(MAX_STAT, Math.round((1000 + 55*a + 25*b + 12*c + breadth)/100)/10);
}
/** What the stats are worth in a fight. `ultimatePct` is how much of the Ultimate gauge fills in a round. */
export function deriveCombatStats(s: Stats) {
  const of = (key: StatKey) => tenths(s[key].value);
  return { hp: 10 * of('END'), physAtk: 10 * of('STR'), magicAtk: 10 * of('INT'), critPct: of('PROF'),
    evasionPct: of('DEX'), resist: of('WIS'), auraPct: of('CHA') / 10, ultimatePct: 10 + of('SOUL') };
}
export type CombatStats = ReturnType<typeof deriveCombatStats>;
const PACT = 3 * DAY;
const pactStart = (p: Pick<Profile, 'comebackPact'>) => p.comebackPact?.active ? Date.parse(p.comebackPact.expiresAt) - PACT : Infinity;
/** Whether the player has done nothing since the Comeback Pact was made. Its three days start with the first activity. */
export const pactWaits = (p: Pick<Profile, 'comebackPact' | 'stats'>) =>
  !!p.comebackPact?.active && STAT_KEYS.every(k => Date.parse(p.stats[k].lastActiveAt) < pactStart(p));
const expirePact = <P extends Profile>(p: P, at: number): P =>
  at >= pactStart(p) + PACT && !pactWaits(p) ? { ...p, comebackPact: null } : p;
const startPact = <P extends Profile>(p: P, at: number): P => at >= pactStart(p) && pactWaits(p)
  ? { ...p, comebackPact: { ...p.comebackPact!, expiresAt: new Date(at + PACT).toISOString() } } : expirePact(p, at);
const deepMinutes = (day: Day) => day.minutes ?? Math.floor(((day.raw.INT ?? 0) + (day.raw.PROF ?? 0)) / 4);
const change = (days: ReadonlyMap<string, Day>, key: string, part: Partial<Day>) =>
  new Map(days).set(key, { credited: 0, raw: {}, micro: {}, ...days.get(key), ...part });
/** The ceiling rises by itself when the value reaches it. Only the top of the scale locks. */
function openRank(stat: StatEntry) {
  stat.rankCeiling = Math.max(stat.rankCeiling, Math.min(MAX_STAT, Math.floor(tenths(stat.value)/10)+1));
  stat.rankLocked = stat.value >= MAX_STAT;
}
export function applyAction<P extends Profile>(state: EngineState<P>, action: Action): EngineState<P> {
  if (!action.clientEventId) throw new Error('Missing event ID');
  if (state.seen.has(action.clientEventId)) return state;
  const dayKey = utcDay(action.occurredAt);
  const seen = new Set(state.seen).add(action.clientEventId);
  switch (action.kind) { // These are no activity: no stat gets fresh and no pact starts.
    case 'tempo': return { ...state, seen, profile: { ...state.profile, tempoMode: action.tempoMode } };
    case 'rest': return { ...state, seen, days: change(state.days, action.day, { rest: true }) };
    case 'plant': return { ...state, seen, profile: { ...state.profile, mysterySeeds: state.profile.mysterySeeds - 1 } };
    case 'lapse': {
      const { stats } = state.profile;
      const WIS = { ...stats.WIS, value: (tenths(stats.WIS.value) - 1) / 10, rankLocked: false };
      return { ...state, seen, days: change(state.days, dayKey, { lapse: true }), profile: { ...state.profile, stats: { ...stats, WIS } } };
    }
  }
  const key = action.kind === 'practice' ? 'PROF' : action.statKey;
  if (!STAT_KEYS.includes(key)) throw new Error('Unknown stat');
  const at = Date.parse(action.occurredAt);
  const profile = { ...startPact(state.profile, at), stats: { ...state.profile.stats } };
  const stat = profile.stats[key] = { ...profile.stats[key] };
  let days = state.days;
  if (action.kind === 'passedTrial') {
    if (stat.rankLocked && stat.rankCeiling < MAX_STAT) { stat.rankCeiling++; stat.rankLocked = false; }
  } else if (action.kind === 'practice') {
    stat.value = computeProf(action.masteries);
    openRank(stat);
  } else {
    if (!Number.isSafeInteger(action.xp) || action.xp < 0) throw new RangeError('Invalid XP');
    const day: Day = days.get(dayKey) ?? { credited: 0, raw: {}, micro: {} };
    const slots = day.micro[key] ?? 0;
    const award = action.micro && slots >= 3 ? 0 : action.xp;
    const raw = day.raw[key] ?? 0;
    const end = Math.min(600, raw + award);
    const full = Math.min(end,400) - Math.min(raw,400);
    const base = full + Math.floor((end-raw-full)/2);
    const credit = Math.min(1800-day.credited, Math.floor(base*(at >= pactStart(profile) ? 1.5 : 1)));
    days = change(days, dayKey, { credited: day.credited+credit, raw: { ...day.raw, [key]: end },
      micro: { ...day.micro, [key]: slots + Number(!!action.micro && credit > 0) },
      ...(action.minutes && { minutes: deepMinutes(day) + action.minutes }) });
    if (action.gift) {
      profile[action.gift.item]++;
      days = change(days, action.gift.day, { item: true });
    }
    stat.xp += credit;
    let t = tenths(stat.value);
    while (t < MAX_STAT*10 && stat.xp >= threshold(t)) { stat.xp -= threshold(t); t++; }
    stat.value = t/10;
    openRank(stat);
    if (stat.rankLocked) { profile.mana += Math.floor(stat.xp/100); stat.xp = 0; }
  }
  stat.lastActiveAt = at >= Date.parse(stat.lastActiveAt) ? action.occurredAt : stat.lastActiveAt;
  stat.rustState = 'active';
  profile.level = Math.max(profile.level, computeLevel(profile.stats));
  profile.peakLevel = Math.max(profile.peakLevel, profile.level);
  return { ...state, profile, days, seen };
}
interface Quota { done: number; target: number }
export interface MaintenancePlan {
  tempoMode: TempoMode;
  quotas: { physicalSessions: Quota; focusMinutes: Quota; friendTouchpoints: Quota };
}
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
/** What the player did in the seven UTC days up to `day`. A goal that is met keeps its stats from rusting. */
export function weekQuotas(days: ReadonlyMap<string, Day>, day: string): MaintenancePlan['quotas'] & { restDays: Quota } {
  let sessions = 0, minutes = 0, contacts = 0, rests = 0;
  for (let back = 0; back < 7; back++) {
    const entry = days.get(dayOf(Date.parse(day) - back * DAY));
    if (!entry) continue;
    const active = (key: StatKey) => Number((entry.raw[key] ?? 0) > 0);
    sessions += active('STR') + active('END') + active('DEX');
    minutes += deepMinutes(entry);
    contacts += active('CHA');
    rests += Number(!!entry.rest);
  }
  return {
    physicalSessions: { done: sessions, target: 3 }, focusMinutes: { done: minutes, target: 480 },
    friendTouchpoints: { done: contacts, target: 3 }, restDays: { done: rests, target: 2 },
  };
}
/** The date on the calendar of this device, some days later or earlier with `offset`. */
export function localDay(date: Date, offset = 0) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}
/** Whether a player somewhere on Earth can call `day` today at that moment. */
export function isToday(day: string, at: string) {
  const start = Date.parse(day), since = Date.parse(at) - start;
  return since >= -14 * HOUR && since < CLOSES_AFTER && dayOf(start) === day;
}
/** Closes every day that is over at that moment. Each one can cost stats that were idle too long. */
export function settle<P extends Profile>(state: EngineState<P>, at: string): EngineState<P> {
  const last = dayOf(Date.parse(at) - CLOSES_AFTER);
  if (last <= state.maintenanceDay) return state;
  let { profile } = state;
  // Without a last day the count starts here.
  const from = Math.max(Date.parse(state.maintenanceDay || last), Date.parse(DECAY_SINCE));
  for (let start = from + DAY; start <= Date.parse(last) && profile.level > 2; start += DAY) {
    const day = dayOf(start);
    if (!state.days.get(day)?.rest) {
      profile = rust(profile, { tempoMode: profile.tempoMode, quotas: weekQuotas(state.days, day) }, start + DAY, start + CLOSES_AFTER);
    }
  }
  return { ...state, profile, maintenanceDay: last };
}
/** One day's loss. Idle time counts up to `end`; a Comeback Pact can start at `closed`. */
export function rust<P extends Profile>(before: P, plan: MaintenancePlan, end: number, closed = end): P {
  const profile = { ...expirePact(before, closed), stats: { ...before.stats } };
  if (profile.level <= 2) return profile;
  let crossedRank = false;
  for (const key of STAT_KEYS) {
    const physical = key === 'STR' || key === 'DEX' || key === 'END';
    const mental = key === 'INT' || key === 'WIS' || key === 'PROF';
    const quota = physical ? plan.quotas.physicalSessions : mental ? plan.quotas.focusMinutes : key === 'CHA' ? plan.quotas.friendTouchpoints : undefined;
    const old = profile.stats[key];
    if (quota && quota.done >= quota.target || plan.tempoMode === 'recovery' && key !== 'END' && (physical || mental)) {
      profile.stats[key] = { ...old, rustState: 'active' };
      continue;
    }
    const due = physical ? (plan.tempoMode === 'sprint' ? 7 : 6) : mental ? 7 : 14;
    const age = Math.floor((end-Date.parse(old.lastActiveAt))/DAY);
    if (age < due-1) continue;
    const stat = profile.stats[key] = { ...old, rustState: age < due ? 'warning' : 'rusty' };
    if (age < due) continue;
    if (stat.xp > 0) stat.xp = 0;
    else stat.value = Math.max(10,tenths(stat.value)-1)/10;
    stat.rankLocked = stat.value >= MAX_STAT;
    crossedRank ||= old.value >= old.rankCeiling-1 && stat.value < old.rankCeiling-1;
  }
  const floor = Math.floor(Math.min(...STAT_KEYS.map(k => profile.stats[k].value)));
  const level = Math.max(2, Math.min(profile.level, floor));
  if (crossedRank || level < profile.level) {
    const eligible = STAT_KEYS.every(k => profile.stats[k].rankCeiling-1-profile.stats[k].value <= 1);
    const targetLevel = Math.max(profile.level, profile.comebackPact?.active ? profile.comebackPact.targetLevel : 0);
    profile.comebackPact = eligible ? { active: true, targetLevel, multiplier: 1.5, expiresAt: new Date(closed + PACT).toISOString() } : null;
    profile.level = level;
  }
  return profile;
}
