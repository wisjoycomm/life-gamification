import { create } from "zustand";
import { persist } from "zustand/middleware";
import { creditedXp, type StatKey } from "../core-engine";
import { activityStat, isActivity, type ActivityId } from "../core-engine/activities";
import { focusDurations, toAction } from "../core-engine/intents";
import { getSpeciesGrowthMinutes, isMysterySeed, isPlainSeed, premiumColorOf, growsIn, rollMysterySeed, rollSeed, speciesOf, TREE_SPECIES, type GardenBiome, type TreeSpecies } from "../ui/focus/garden-pcg";
import { WIDE_LAND, type Place } from "../ui/focus/garden-place";
import { savedBiome } from "../ui/focus/saved-biome";
import { huntAt, sightRarity, weatherAt } from "../ui/focus/climate";
import { isMix, isWeatherChoice, type SoundId, type Weather, type WeatherChoice } from "../ui/focus/weather";
import { currentPlace, dewOf, firstPlace, isUnlocked, ownedPlaces, placePrice, samePlace, type PlaceData } from "./places";
import { isPremium } from "./premium";
import { usePlanStore } from "./plan";
import { act, useStore } from "./store";
import { newId } from "./new-id";

/**
 * The minutes to choose from: 15 is a small first step, 30 the default, and 45 to 90 are for work that takes long to get
 * into. Why: .docs/game-design.md.
 */
export const focusChoices: readonly number[] = [15, 30, 45, 60, 90];
/** The offered length closest to one that an older version saved. */
export const nearestChoice = (minutes: number) => focusChoices.reduce((best, choice) => Math.abs(choice - minutes) < Math.abs(best - minutes) ? choice : best);
export type FocusTarget = StatKey;
export const strictLimitMs = 25_000;
export const holdLimitMs = 15_000;
/** A tree dies when it withers for this time. */
export const witherLimit = 3;
/** So many finished sessions, with no withering between them, take one withering back. */
export const healSessions = 3;
/** A session that was started by mistake can be cancelled for this time, as if it had never been. */
export const cancelMs = 10_000;
export const focusNoteLimit = 240;

/** What a session has seen. `wild`: it came by itself. A weather that the player chose is only a picture, never a find. */
export type TreeSight = { place: Place; weather: Weather; at: number; wild: boolean };
/** A finished session that fed a tree. Those of older versions have no sight. */
export type TreeSession = { at: number; minutes: number; note: string; sight?: TreeSight };

export type ActiveTree = {
  seed: number;
  species: TreeSpecies;
  variantIndex?: number;
  grownMinutes: number;
  targetMinutes: number;
  /** Oldest first. Trees planted before the app kept this list have none, or only the later sessions. */
  sessions?: TreeSession[];
  /** The last session was given up. The minutes stay. The next session brings the tree back little by little (`wiltAt`), and its end clears this. */
  withered?: true;
  /** How often a session of this tree was given up. At `witherLimit` it dies. */
  withers?: number;
  /** Sessions finished since the last withering, or since they last took one back (then 0). See `healSessions`. */
  healed?: number;
  /** How many minutes old it looked when its session was given up. Those minutes do not count, but the picture must not jump back. */
  stood?: number;
};

export type MatureTreeRecord = Omit<ActiveTree, "withered" | "withers" | "healed" | "stood"> & {
  completedAt: number;
  /** Names the card of this tree for good, whoever has it. */
  id?: string;
  /** The name that its owner has signed it with. */
  owner?: string;
  /** Its card belongs to someone else now. The tree still counts as grown. */
  given?: true;
};

type Session = ({ status: "running"; endsAt: number } | { status: "paused"; remaining: number; /** Sessions that an older version paused have none. */ pausedAt?: number } | { status: "ready"; /** When its time was over. */ endedAt?: number }) & {
  /** The time that earlier holds of this session took. */
  held?: number;
  /** How withered the tree was when the session last stopped or went on, and the time that was left then. */
  dry?: { wilt: number; remaining: number };
  /** Names the one action that ends this session, so two open tabs cannot report it twice. Older sessions have none. */
  id?: string;
};
/** XP that counted after daily caps. `locked`: the stat is at its ceiling, so XP turns into Mana. */
type Reward = { xp: number; locked: boolean };
/** Sessions saved before rewards existed have no minutes or reward. */
type Outcome = { status: "grown"; target: FocusTarget; note: string; minutes?: number; reward?: Reward } | { status: "withered" };
type FocusData = PlaceData & {
  duration: number;
  activity: ActivityId;
  /** The stat of the running or last session. The activity decides it. */
  target: FocusTarget;
  session: Session | null;
  awaySince: number | null;
  history: Outcome[];
  /** The player has met the tree and SOUL, after the first session that went well. */
  introduced: boolean;
  preferredSpecies: TreeSpecies | "auto";
  activeTree: ActiveTree;
  /** Trees that wait in other places. Some regions have a tree of their own (`speciesOf`), and the garden there has its own one. At most one for each such region. */
  waiting: ActiveTree[];
  forest: MatureTreeRecord[];
  /** Cards that friends gave to the player. They open no place and buy nothing. */
  received: MatureTreeRecord[];
  justMatured: MatureTreeRecord | null;
  /** Trees that died, oldest first; `completedAt` is when. They stay in the collection, but open no place and buy nothing. */
  dead: MatureTreeRecord[];
  /** Stands in the garden until the next session. `wis`: it cost WIS. Without roots (`isRooted`) it was only a seed, and is not in `dead`. */
  justDied: MatureTreeRecord & { wis: boolean; stood?: number } | null;
  weather: WeatherChoice;
  /** The garden can be heard. */
  sound: boolean;
  /** Sounds that the player picked. Null: the ones that belong to the place and the weather. */
  mix: SoundId[] | null;
};

const newLand = () => WIDE_LAND + Math.floor(Math.random() * 0x7fffffff) + 1;

interface FocusStore extends FocusData {
  select: (selection: Partial<Pick<FocusData, "duration" | "activity">>) => void;
  /** Changes the seed in the ground. A tree with roots stays what it is, and the choice is for the next one. */
  selectSpecies: (choice: TreeSpecies | "auto") => void;
  selectVariant: (species: TreeSpecies, variantIndex: number, seed?: number) => void;
  /** Uses up a Mystery Seed: the tree keeps its minutes and gets a form and colors that nothing else gives. */
  plantMysterySeed: () => void;
  setActiveTreeMinutes: (minutes: number) => void;
  toggle: (now: number) => void;
  observe: (now: number, away: boolean) => void;
  abandon: (now: number) => void;
  /** The first word of giving up. In the first `cancelMs` it takes the whole session back. Later the clock stops, the tree withers, and for `holdLimitMs` the player can still go on (`toggle`). */
  hold: (now: number) => void;
  /** In a hold: lets the tree die, plants another one and starts its first session at once. */
  replant: (now: number) => void;
  complete: (note: string, now?: number) => void;
  setAir: (air: Partial<Pick<FocusData, "weather" | "sound" | "mix">>) => void;
  /** Goes to a place that the player has. */
  visit: (place: Place) => void;
  /** Pays with dew for one more place of a kind that is open, and goes there. */
  buyPlace: (place: Place) => void;
}

/** Only Premium chooses, and only among what grows there. A choice that does not count waits without doing anything. */
function pickSpecies(choice: TreeSpecies | "auto", biome: GardenBiome) {
  const all = speciesOf(biome);
  return choice === "auto" || !isPremium() || !growsIn(choice, biome) ? all[Math.floor(Math.random() * all.length)] : choice;
}
const hereOf = (state: FocusData) => currentPlace(state, isPremium()).biome;
/** A seed that looks like any other one, for a place where the player has not planted yet. */
const firstSeed = (biome: GardenBiome): ActiveTree => ({ ...createActiveTree(speciesOf(biome)[0], 1), variantIndex: undefined });
/** The tree that stands in this kind of place: the one that grows, or the one that waits there. */
export const treeIn = ({ activeTree, waiting }: Pick<FocusData, "activeTree" | "waiting">, biome: GardenBiome): ActiveTree =>
  [activeTree, ...waiting].find(({ species }) => growsIn(species, biome)) ?? firstSeed(biome);

/** Goes to a place. Where the tree of this garden cannot grow, it waits, and the one of the other place goes on. */
function moveTo(state: FocusData, place: Place): Partial<FocusData> {
  if (growsIn(state.activeTree.species, place.biome)) return { place };
  const found = state.waiting.find(({ species }) => growsIn(species, place.biome));
  return {
    place, justMatured: null, justDied: null,
    activeTree: found ?? createActiveTree(pickSpecies(state.preferredSpecies, place.biome)),
    waiting: [...state.waiting.filter((tree) => tree !== found), state.activeTree],
  };
}

/** A seed by chance. In Free it never holds a rare form or a wonder. */
function newSeed() {
  let seed = rollSeed();
  if (!isPremium()) while (!isPlainSeed(seed)) seed = rollSeed();
  return seed;
}

/** `minutes` come from the tree before it. They never fill a whole tree. */
function createActiveTree(species: TreeSpecies, seed = newSeed(), minutes = 0): ActiveTree {
  const targetMinutes = getSpeciesGrowthMinutes(species);
  return { seed, species, variantIndex: isPremium() ? premiumColorOf(seed, species) : undefined, grownMinutes: Math.min(minutes, targetMinutes - 1), targetMinutes, sessions: [] };
}

/** Whether a session of its own has fed the tree. From then on it keeps its species until it is grown. */
export const isRooted = ({ sessions, grownMinutes }: Pick<ActiveTree, "sessions" | "grownMinutes">) => sessions ? sessions.length > 0 : grownMinutes > 0;

export function focusRemaining({ session, duration }: Pick<FocusData, "session" | "duration">, now: number): number {
  if (session?.status === "running") return Math.max(0, session.endsAt - now);
  if (session?.status === "paused") return session.remaining;
  return session ? 0 : duration * 60_000;
}

/** How long the player can still change their mind about giving up. All holds of one session together get `holdLimitMs`. */
export function holdLeft(session: Session | null, now: number): number {
  const since = session?.status === "paused" ? session.pausedAt ?? now : now;
  return Math.max(0, holdLimitMs - (session?.held ?? 0) - Math.max(0, now - since));
}

/** Whether the session is so new that giving up only cancels it. */
export const canCancel = (state: Pick<FocusData, "session" | "duration">, now: number) =>
  state.session?.status === "running" && state.duration * 60_000 - focusRemaining(state, now) < cancelMs;

function rewardSession(target: FocusTarget, duration: number, now: number, id: string | undefined): Reward | undefined {
  const { engine } = useStore.getState();
  if (!engine) return undefined;
  act({ kind: "focus_complete", statKey: target, durationMinutes: duration }, new Date(now), id);
  const after = useStore.getState().engine ?? engine;
  return { xp: creditedXp(after) - creditedXp(engine), locked: after.profile.stats[target].rankLocked };
}

/** The weather over the garden of this session at `now`, with what the session has found. Only Premium can choose another one. */
export function sightAt(state: PlaceData & Pick<FocusData, "forest" | "session" | "duration" | "weather">, now: number): TreeSight {
  const { session, duration, weather } = state, premium = isPremium(), place = currentPlace(state, premium);
  if (premium && weather !== "auto") return { place, weather, at: now, wild: false };
  const end = session?.status === "ready" ? session.endedAt ?? now : now + focusRemaining({ session, duration }, now), at = Math.min(now, end);
  const found = session?.id ? huntAt(place, { id: session.id, from: end - duration * 60_000, minutes: duration }, at) : null;
  return { place, weather: found?.weather ?? weatherAt(place, at), at: found?.at ?? at, wild: true };
}

const RANKS = [null, "Rare", "Epic", "Mythic"] as const;
export const sightRank = ({ place, weather, wild }: TreeSight) => wild ? RANKS.indexOf(sightRarity(place.biome, weather)) : 0;
/** What the card of a tree shows: the rarest sight of all its sessions, and the newest of those. */
export const bestSight = ({ sessions = [] }: Pick<ActiveTree, "sessions">) =>
  sessions.reduce<TreeSight | undefined>((best, { sight }) => sight && (!best || sightRank(sight) >= sightRank(best)) ? sight : best, undefined);

const statFor = (activity: ActivityId) => activityStat(activity, useStore.getState().engine?.profile.stats);

function settle(state: FocusData, outcome: Outcome) {
  return { session: null, awaySince: null, history: [...state.history, outcome] };
}

/** A tree needs this long to come back, or half of a short session. */
const reviveMs = 5 * 60_000;

/**
 * How withered the tree is, from 0 to 1. While the session runs it recovers: at once a little, and more slowly the rest.
 * In a hold it withers, all of it by the end.
 */
export function wiltAt({ activeTree, duration, session }: Pick<FocusData, "activeTree" | "duration" | "session">, now: number) {
  if (!session) return activeTree.withered ? 1 : 0;
  const { wilt: from, remaining: since } = session.dry ?? { wilt: activeTree.withered ? 1 : 0, remaining: duration * 60_000 };
  if (session.status === "ready") return 0;
  if (session.status === "paused") {
    const all = holdLimitMs - (session.held ?? 0);
    return all > 0 ? from + (1 - from) * (1 - holdLeft(session, now) / all) : 1;
  }
  const passed = Math.max(0, since - focusRemaining({ duration, session }, now)) / Math.min(reviveMs, duration * 30_000);
  return 1 - Math.min(1, (1 - from) ** (1 / 0.7) + passed) ** 0.7;
}

/** Trees that withered before the app counted have only the mark. */
export const timesWithered = ({ withers, withered }: ActiveTree) => withers ?? Number(Boolean(withered));

/** The death of a tree takes 0.1 WIS, once a day, and never a level or a rank. */
export function deathCostsWis(now: number) {
  const { engine } = useStore.getState();
  return Boolean(engine) && typeof toAction({ kind: "focus_abandon", clientEventId: "", occurredAt: new Date(now).toISOString() }, engine!) !== "string";
}

/** How old the tree looks in this session. Whoever left has last seen it before the strict limit was over. */
function looks({ activeTree: { grownMinutes, targetMinutes }, duration, session, awaySince }: FocusData, now: number) {
  const seen = awaySince === null ? now : Math.min(now, awaySince + strictLimitMs);
  return Math.min(targetMinutes, grownMinutes + duration - focusRemaining({ duration, session }, seen) / 60_000);
}

/** The tree is gone with its minutes. The collection keeps it as it was, and another seed is in the ground. */
function bury(state: FocusData, now: number) {
  const { seed, species, variantIndex, grownMinutes, targetMinutes, sessions } = state.activeTree;
  const tree: MatureTreeRecord = { seed, species, variantIndex, grownMinutes, targetMinutes, sessions, completedAt: now }, stood = looks(state, now);
  if (!isRooted(tree)) {
    // Only a seed: another one takes its place, with the minutes that the tree before it left over. It costs nothing.
    return {
      ...settle(state, { status: "withered" }), justDied: { ...tree, wis: false, stood },
      activeTree: createActiveTree(pickSpecies(state.preferredSpecies, hereOf(state)), isMysterySeed(seed) ? rollMysterySeed() : undefined, grownMinutes),
    };
  }
  const wis = deathCostsWis(now);
  if (wis) act({ kind: "focus_abandon" }, new Date(now), state.session?.id);
  return {
    ...settle(state, { status: "withered" }), dead: [...state.dead, tree], justDied: { ...tree, wis, stood },
    activeTree: createActiveTree(pickSpecies(state.preferredSpecies, hereOf(state))),
  };
}

/** After a session that was given up the tree keeps its minutes, and the next one brings it back. The last time it dies. */
function wither(state: FocusData, now: number) {
  const withers = timesWithered(state.activeTree) + 1;
  if (withers >= witherLimit) return bury(state, now);
  return { ...settle(state, { status: "withered" }), activeTree: { ...state.activeTree, withered: true as const, withers, healed: undefined, stood: looks(state, now) } };
}

function advance(state: FocusData, now: number): FocusData {
  const { session, awaySince } = state;
  // Nobody changed their mind in time.
  if (session?.status === "paused" && holdLeft(session, now) === 0) return { ...state, ...wither(state, now) };
  if (!session || session.status !== "running") return state;
  const cutoff = Math.min(now, session.endsAt);
  if (awaySince !== null && cutoff - awaySince > strictLimitMs) {
    return { ...state, ...wither(state, now) };
  }
  return now >= session.endsAt
    ? { ...state, session: { id: session.id, status: "ready", endedAt: session.endsAt } as const, awaySince: null }
    : state;
}

/** Trees from before there were cards get a name that is the same at every start. */
function oldCardId(home: number, { seed, completedAt }: MatureTreeRecord, index: number) {
  return [1, 2].map((salt) => {
    let h = Math.imul(salt, 0x9e3779b1);
    for (const part of [home, seed, completedAt % 0x7fffffff, index]) { h = Math.imul(h ^ part, 0x85ebca6b); h ^= h >>> 13; }
    return (h >>> 0).toString(16).padStart(8, "0");
  }).join("");
}

const isLand = (land: unknown): land is number => Number.isInteger(land) && (land as number) > 0;

export function mergeFocusData(persistedState: unknown, currentState: FocusData): FocusData {
  const p = (persistedState ?? {}) as Partial<FocusData>;
  const legacyHistory = Array.isArray(p.history) ? p.history : currentState.history;
  const migratedForest: MatureTreeRecord[] = Array.isArray(p.forest)
    ? p.forest
    : legacyHistory
        .filter((item): item is Extract<Outcome, { status: "grown" }> => item.status === "grown")
        .map((item, idx) => {
          let h = 0x811c9dc5;
          const raw = `${idx}:${item.target}:${item.note}`;
          for (let i = 0; i < raw.length; i++) {
            h ^= raw.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
          }
          const safeSeed = (h >>> 0) || 1;
          const all = speciesOf("hills"), sp = all[safeSeed % all.length];
          const mins = getSpeciesGrowthMinutes(sp);
          return { seed: safeSeed, species: sp, grownMinutes: mins, targetMinutes: mins, completedAt: 0 };
        });
  const readTree = (rawActive: ActiveTree, species: TreeSpecies): ActiveTree => {
    const targetMinutes = getSpeciesGrowthMinutes(species);
    return {
        seed: rawActive.seed,
        species,
        variantIndex: typeof rawActive.variantIndex === "number" ? rawActive.variantIndex : undefined,
        grownMinutes: Math.max(0, Math.min(targetMinutes, Number(rawActive.grownMinutes) || 0)),
        targetMinutes,
        sessions: Array.isArray(rawActive.sessions) ? rawActive.sessions : undefined,
        withered: rawActive.withered,
        withers: rawActive.withers,
        healed: rawActive.healed,
        stood: rawActive.stood,
      };
  };
  const isKnown = (species: TreeSpecies) => TREE_SPECIES.some(({ id }) => id === species);
  const rawActive = p.activeTree;
  const activeTree = rawActive && Number.isFinite(rawActive.seed)
    ? readTree(rawActive, isKnown(rawActive.species) ? rawActive.species : currentState.activeTree.species)
    : currentState.activeTree;
  return {
    ...currentState,
    ...p,
    duration: focusDurations.includes(p.duration as number) ? p.duration as number : currentState.duration,
    activity: isActivity(p.activity) ? p.activity : currentState.activity,
    // Whoever played before there was an introduction needs none.
    introduced: p.introduced ?? legacyHistory.length > 0,
    preferredSpecies: p.preferredSpecies ?? currentState.preferredSpecies,
    activeTree,
    waiting: Array.isArray(p.waiting) ? p.waiting.filter((tree) => Number.isFinite(tree?.seed) && isKnown(tree.species)).map((tree) => readTree(tree, tree.species)) : [],
    forest: migratedForest.map((tree, i) => tree.id ? tree : { ...tree, id: oldCardId(isLand(p.home) ? p.home : 0, tree, i) }),
    justMatured: p.justMatured ?? null,
    received: Array.isArray(p.received) ? p.received : [],
    dead: Array.isArray(p.dead) ? p.dead : [],
    justDied: p.justDied ?? null,
    home: isLand(p.home) ? p.home : currentState.home,
    bought: Array.isArray(p.bought) ? p.bought : [],
    kept: Array.isArray(p.kept) ? p.kept : [],
    spent: Number(p.spent) || 0,
    place: p.place ?? null,
    weather: isWeatherChoice(p.weather) ? p.weather : "auto",
    sound: p.sound === true,
    mix: isMix(p.mix ?? null) ? p.mix ?? null : null,
  };
}

// ponytail: the server trusts the reported session up to its daily limits; the server Focus timer needs a connection from start to end.
export const useFocusStore = create<FocusStore>()(persist((set, get) => ({
  duration: 30,
  activity: "deep",
  target: "INT",
  session: null,
  awaySince: null,
  history: [],
  introduced: false,
  preferredSpecies: "auto",
  activeTree: { ...createActiveTree("willow", 42), variantIndex: undefined },
  waiting: [],
  forest: [],
  received: [],
  dead: [],
  justMatured: null, justDied: null,
  home: 0,
  bought: [],
  kept: [],
  spent: 0,
  place: null,
  weather: "auto",
  sound: false,
  mix: null,
  setAir: (air) => set(air),
  visit: (place) => {
    const state = get();
    if (state.session && !growsIn(state.activeTree.species, place.biome)) return;
    if (ownedPlaces(state, isPremium()).some((own) => samePlace(own, place))) set(moveTo(state, place));
  },
  buyPlace: (place) => {
    const state = get(), price = placePrice(state);
    if (!isUnlocked(state, place.biome, isPremium()) || dewOf(state) < price || ownedPlaces(state, isPremium()).some((own) => samePlace(own, place))) return;
    if (state.session && !growsIn(state.activeTree.species, place.biome)) return;
    set({ ...moveTo(state, place), bought: [...state.bought, place], spent: state.spent + price });
  },
  select: (selection) => {
    if (!get().session) set(selection.activity ? { ...selection, target: statFor(selection.activity) } : selection);
  },
  selectSpecies: (choice) => {
    const { session, activeTree } = get();
    if (session || !isPremium()) return;
    set(isRooted(activeTree) ? { preferredSpecies: choice } : {
      preferredSpecies: choice,
      justMatured: null, justDied: null,
      activeTree: createActiveTree(pickSpecies(choice, hereOf(get())), activeTree.seed, activeTree.grownMinutes),
    });
  },
  selectVariant: (species, variantIndex, seed) => {
    const state = get();
    if (state.session) return;
    const nextTarget = getSpeciesGrowthMinutes(species);
    set({
      preferredSpecies: species,
      justMatured: null, justDied: null,
      activeTree: {
        ...state.activeTree,
        species,
        variantIndex,
        seed: seed ?? state.activeTree.seed,
        targetMinutes: nextTarget,
        grownMinutes: Math.min(state.activeTree.grownMinutes, nextTarget),
      },
    });
  },
  plantMysterySeed: () => {
    const { session, activeTree } = get();
    const seeds = () => useStore.getState().engine?.profile.mysterySeeds ?? 0;
    const before = seeds();
    if (session || isMysterySeed(activeTree.seed) || !isPremium()) return;
    act({ kind: "seed_plant" });
    if (seeds() < before) set({ justMatured: null, justDied: null, activeTree: { ...activeTree, seed: rollMysterySeed(), variantIndex: undefined, withered: undefined } });
  },
  setActiveTreeMinutes: (minutes) => {
    const state = get();
    const clamped = Math.max(0, Math.min(state.activeTree.targetMinutes, Math.round(minutes)));
    set({
      justMatured: null, justDied: null,
      activeTree: { ...state.activeTree, grownMinutes: clamped },
    });
  },
  toggle: (now) => {
    const { session } = get();
    const state = advance(get(), now);
    if (state.session !== session) { set(state); return; }
    if (session && session.status !== "paused") return;
    const remaining = focusRemaining(state, now);
    set({
      session: {
        id: session ? session.id : newId(), status: "running", endsAt: now + remaining,
        ...(session && { held: holdLimitMs - holdLeft(session, now), dry: { wilt: wiltAt(state, now), remaining } }),
      },
      awaySince: null,
      ...(session ? {} : { justMatured: null, justDied: null, target: statFor(state.activity) }),
    });
  },
  hold: (now) => {
    const state = advance(get(), now), { session } = state;
    if (session?.status !== "running") { if (state !== get()) set(state); return; }
    if (canCancel(state, now)) { set({ session: null, awaySince: null }); return; }
    // Less than a second is of no use to anyone.
    if (holdLeft(session, now) < 1_000) { set(wither(state, now)); return; }
    const remaining = focusRemaining(state, now);
    set({ session: { id: session.id, status: "paused", remaining, pausedAt: now, held: session.held, dry: { wilt: wiltAt(state, now), remaining } }, awaySince: null });
  },
  observe: (now, away) => {
    const current = get();
    // Older versions could pause a session for any time. It goes on where it was.
    if (current.session?.status === "paused" && current.session.pausedAt === undefined) { current.toggle(now); return; }
    const state = advance(current, now);
    const awaySince = away && state.session?.status === "running" ? state.awaySince ?? now : null;
    if (state !== current || awaySince !== state.awaySince) set({ ...state, awaySince });
  },
  abandon: (now) => {
    const state = advance(get(), now);
    // A session whose time is over is done. Nobody can lose it any more.
    if (state.session && state.session.status !== "ready") set(wither(state, now));
    else if (state !== get()) set(state);
  },
  replant: (now) => {
    const state = advance(get(), now);
    if (state.session?.status !== "paused") { if (state !== get()) set(state); return; }
    set({
      ...bury(state, now),
      session: { id: newId(), status: "running", endsAt: now + state.duration * 60_000 }, target: statFor(state.activity),
    });
  },
  complete: (input, now = Date.now()) => {
    const state = get();
    const note = input.trim();
    if (state.session?.status !== "ready" || note.length > focusNoteLimit || /[\r\n\u2028\u2029]/.test(note)) {
      return;
    }
    const outcome: Outcome = {
      status: "grown", target: state.target, note, minutes: state.duration,
      reward: rewardSession(state.target, state.duration, now, state.session.id),
    };
    const { seed, species, variantIndex, targetMinutes, sessions = [], healed = 0 } = state.activeTree, before = timesWithered(state.activeTree);
    const minutes = state.activeTree.grownMinutes + state.duration;
    const fed = { seed, species, variantIndex, targetMinutes, sessions: [...sessions, { at: now, minutes: state.duration, note, sight: sightAt(state, now) }] };
    if (minutes >= targetMinutes) {
      const matured: MatureTreeRecord = { ...fed, grownMinutes: targetMinutes, completedAt: now, id: newId(), owner: usePlanStore.getState().plan?.playerName };
      set({
        ...settle(state, outcome),
        forest: [...state.forest, matured],
        justMatured: matured, justDied: null,
        // What the grown tree did not need feeds the next seed.
        activeTree: createActiveTree(pickSpecies(state.preferredSpecies, hereOf(state)), undefined, minutes - targetMinutes),
      });
      return;
    }
    const heals = before > 0 && healed + 1 >= healSessions;
    set({
      ...settle(state, outcome), justMatured: null, justDied: null,
      activeTree: { ...fed, grownMinutes: minutes, ...(before > 0 && { withers: before - Number(heals), healed: heals ? 0 : healed + 1 }) },
    });
  },
}), {
  name: "lifeos-focus",
  skipHydration: true,
  onRehydrateStorage: () => (state) => {
    if (!state || state.home) return;
    // The first start with places. Whoever had chosen another scene before keeps it, whatever has grown so far.
    const home = newLand(), kept = savedBiome();
    useFocusStore.setState({ home, kept: [kept], place: firstPlace(home, kept) });
  },
  merge: (persistedState, currentState) => ({
    ...currentState,
    ...mergeFocusData(persistedState, currentState),
  }),
}));
