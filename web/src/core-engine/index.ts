export const STAT_KEYS = ['STR', 'END', 'DEX', 'INT', 'WIS', 'PROF', 'CHA', 'SOUL'] as const;
export const MAX_STAT = 6;
export type StatKey = typeof STAT_KEYS[number];
export interface StatEntry {
  value: number; xp: number; rankCeiling: number; rankLocked: boolean;
  lastActiveAt: string; rustState: 'active' | 'warning' | 'rusty';
}
type Stats = Record<StatKey, StatEntry>;
export interface Profile {
  stats: Stats; level: number; peakLevel: number; mana: number;
  comebackPact: { active: boolean; targetLevel: number; multiplier: number; expiresAt: string } | null;
}
/** A new Lv.1 character. Keep the numbers equal to the server's first profile (server/internal/api/player.go, load). */
export function newProfile(at: string): Profile {
  return {
    stats: Object.fromEntries(STAT_KEYS.map(key => [key, {
      value: 1, xp: 0, rankCeiling: 2, rankLocked: false, lastActiveAt: at, rustState: 'active',
    }])) as Stats,
    level: 1, peakLevel: 1, mana: 3, comebackPact: null,
  };
}
interface Day { credited: number; raw: Partial<Record<StatKey, number>>; micro: Partial<Record<StatKey, number>> }
export function initialState<P extends Profile>(profile: P) {
  return { profile, days: new Map<string, Day>(), seen: new Set<string>(), maintenanceDay: '' };
}
export type EngineState<P extends Profile = Profile> = ReturnType<typeof initialState<P>>;
// Resolved by the trusted quest catalog, trial verifier or portfolio store, never client metadata.
export type Action = { clientEventId: string; occurredAt: string } & (
  | { kind: 'award'; statKey: StatKey; xp: number; micro?: boolean }
  | { kind: 'passedTrial'; statKey: StatKey }
  | { kind: 'practice'; masteries: readonly number[] }
);
const DAY = 86_400_000;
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
export function deriveCombatStats(s: Stats) {
  return { hp: tenths(s.END.value), physAtk: s.STR.value, magicAtk: s.INT.value, critPct: s.PROF.value,
    evasionPct: s.DEX.value, resist: s.WIS.value, auraPct: s.CHA.value };
}
function expirePact<P extends Profile>(p: P, at: string): P {
  return p.comebackPact?.active && Date.parse(p.comebackPact.expiresAt) <= Date.parse(at)
    ? { ...p, comebackPact: null } : p;
}
export function applyAction<P extends Profile>(state: EngineState<P>, action: Action): EngineState<P> {
  if (!action.clientEventId) throw new Error('Missing event ID');
  if (state.seen.has(action.clientEventId)) return state;
  const dayKey = utcDay(action.occurredAt);
  const key = action.kind === 'practice' ? 'PROF' : action.statKey;
  if (!STAT_KEYS.includes(key)) throw new Error('Unknown stat');
  const profile = { ...expirePact(state.profile, action.occurredAt), stats: { ...state.profile.stats } };
  const stat = profile.stats[key] = { ...profile.stats[key] };
  let days = state.days;
  if (action.kind === 'passedTrial') {
    if (stat.rankLocked && stat.rankCeiling < MAX_STAT) { stat.rankCeiling++; stat.rankLocked = false; }
  } else if (action.kind === 'practice') {
    const cap = Math.min(stat.rankCeiling, MAX_STAT);
    stat.value = Math.min(cap, computeProf(action.masteries));
    stat.rankLocked = stat.value === cap;
  } else {
    if (!Number.isSafeInteger(action.xp) || action.xp < 0) throw new RangeError('Invalid XP');
    const day = days.get(dayKey) ?? { credited: 0, raw: {}, micro: {} } as Day;
    const slots = day.micro[key] ?? 0;
    const award = action.micro && slots >= 3 ? 0 : action.xp;
    const raw = day.raw[key] ?? 0;
    const end = Math.min(600, raw + award);
    const full = Math.min(end,400) - Math.min(raw,400);
    const base = full + Math.floor((end-raw-full)/2);
    const credit = Math.min(1800-day.credited, Math.floor(base*(profile.comebackPact?.active ? 1.5 : 1)));
    days = new Map(days).set(dayKey, { credited: day.credited+credit, raw: { ...day.raw, [key]: end },
      micro: { ...day.micro, [key]: slots + Number(!!action.micro && slots < 3) } });
    stat.xp += credit;
    const capTenths = Math.min(stat.rankCeiling, MAX_STAT) * 10;
    let t = tenths(stat.value);
    while (t < capTenths && stat.xp >= threshold(t)) { stat.xp -= threshold(t); t++; }
    stat.value = t/10;
    stat.rankLocked = t >= capTenths;
    if (stat.rankLocked) { profile.mana += Math.floor(stat.xp/100); stat.xp = 0; }
  }
  stat.lastActiveAt = Date.parse(action.occurredAt) >= Date.parse(stat.lastActiveAt) ? action.occurredAt : stat.lastActiveAt;
  stat.rustState = 'active';
  profile.level = Math.max(profile.level, computeLevel(profile.stats));
  profile.peakLevel = Math.max(profile.peakLevel, profile.level);
  return { ...state, profile, days, seen: new Set(state.seen).add(action.clientEventId) };
}
interface Quota { done: number; target: number }
export interface MaintenancePlan {
  tempoMode: 'normal' | 'sprint' | 'recovery';
  quotas: { physicalSessions: Quota; focusMinutes: Quota; friendTouchpoints: Quota };
}
export function applyDecay<P extends Profile>(state: EngineState<P>, plan: MaintenancePlan, at: string, restDay = false): EngineState<P> {
  const day = utcDay(at);
  if (day <= state.maintenanceDay) return state;
  const profile = { ...expirePact(state.profile, at), stats: { ...state.profile.stats } };
  const next = { ...state, profile, maintenanceDay: day };
  if (profile.level <= 2 || restDay) return next;
  let crossedRank = false;
  for (const key of STAT_KEYS) {
    const physical = key === 'STR' || key === 'DEX' || key === 'END';
    const mental = key === 'INT' || key === 'WIS' || key === 'PROF';
    const quota = physical ? plan.quotas.physicalSessions : mental ? plan.quotas.focusMinutes : key === 'CHA' ? plan.quotas.friendTouchpoints : undefined;
    if (quota && quota.done >= quota.target || plan.tempoMode === 'recovery' && key !== 'END' && (physical || mental)) continue;
    const due = physical ? (plan.tempoMode === 'sprint' ? 7 : 6) : mental ? 7 : 14;
    const old = profile.stats[key];
    const age = Math.floor((Date.parse(at)-Date.parse(old.lastActiveAt))/DAY);
    if (age < due-1) continue;
    const stat = profile.stats[key] = { ...old, rustState: age < due ? 'warning' : 'rusty' };
    if (age < due) continue;
    if (stat.xp > 0) stat.xp = 0;
    else stat.value = Math.max(10,tenths(stat.value)-1)/10;
    stat.rankLocked = stat.value === stat.rankCeiling;
    crossedRank ||= old.value >= old.rankCeiling-1 && stat.value < old.rankCeiling-1;
  }
  const floor = Math.floor(Math.min(...STAT_KEYS.map(k => profile.stats[k].value)));
  const level = Math.max(2, Math.min(profile.level, floor));
  if (crossedRank || level < profile.level) {
    const eligible = STAT_KEYS.every(k => profile.stats[k].rankCeiling-1-profile.stats[k].value <= 1);
    profile.comebackPact = eligible ? { active: true, targetLevel: profile.level, multiplier: 1.5,
      expiresAt: new Date(Date.parse(at)+3*DAY).toISOString() } : null;
    profile.level = level;
  }
  return next;
}
// Start from the authoritative snapshot (including counters), then replay unacknowledged actions.
export function reconcile<P extends Profile>(snapshot: EngineState<P>, pending: readonly Action[]) {
  return pending.reduce(applyAction<P>, snapshot);
}
