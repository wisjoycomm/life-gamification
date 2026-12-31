import { create } from "zustand";
import { persist } from "zustand/middleware";
import { creditedXp, type StatKey } from "../core-engine";
import { activityStat, isActivity, type ActivityId } from "../core-engine/activities";
import { focusDurations } from "../core-engine/intents";
import { getSpeciesGrowthMinutes, isMysterySeed, rollMysterySeed, TREE_SPECIES, type TreeSpecies } from "../ui/focus/garden-pcg";
import type { Place } from "../ui/focus/garden-place";
import { savedBiome } from "../ui/focus/saved-biome";
import { isMix, isWeatherChoice, type SoundId, type WeatherChoice } from "../ui/focus/weather";
import { dewOf, firstPlace, isUnlocked, ownedPlaces, placePrice, samePlace, type PlaceData } from "./places";
import { act, useStore } from "./store";
import { newId } from "./new-id";

export { focusDurations };
export type FocusTarget = StatKey;
export const strictLimitMs = 25_000;
export const focusNoteLimit = 240;

/** A finished session that fed a tree. */
export type TreeSession = { at: number; minutes: number; note: string };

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
};

export type MatureTreeRecord = Omit<ActiveTree, "withered"> & { completedAt: number };

type Session = ({ status: "running"; endsAt: number } | { status: "paused"; remaining: number } | { status: "ready" }) & {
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
  preferredSpecies: TreeSpecies | "auto";
  activeTree: ActiveTree;
  forest: MatureTreeRecord[];
  justMatured: MatureTreeRecord | null;
  weather: WeatherChoice;
  /** The garden can be heard. */
  sound: boolean;
  /** Sounds that the player picked. Null: the ones that belong to the place and the weather. */
  mix: SoundId[] | null;
};

const newLand = () => Math.floor(Math.random() * 0x7fffffff) + 1;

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
  complete: (note: string, now?: number) => void;
  setAir: (air: Partial<Pick<FocusData, "weather" | "sound" | "mix">>) => void;
  /** Goes to a place that the player has. */
  visit: (place: Place) => void;
  /** Pays with dew for one more place of a kind that is open, and goes there. */
  buyPlace: (place: Place) => void;
}

const pickSpecies = (choice: TreeSpecies | "auto") => choice === "auto" ? TREE_SPECIES[Math.floor(Math.random() * TREE_SPECIES.length)].id : choice;

/** `minutes` come from the tree before it. They never fill a whole tree. */
function createActiveTree(species: TreeSpecies, seed = Math.floor(Math.random() * 0x7fffffff) + 1, minutes = 0): ActiveTree {
  const targetMinutes = getSpeciesGrowthMinutes(species);
  return { seed, species, grownMinutes: Math.min(minutes, targetMinutes - 1), targetMinutes, sessions: [] };
}

/** Whether a session of its own has fed the tree. From then on it keeps its species until it is grown. */
export const isRooted = ({ sessions, grownMinutes }: ActiveTree) => sessions ? sessions.length > 0 : grownMinutes > 0;

export function focusRemaining({ session, duration }: Pick<FocusData, "session" | "duration">, now: number): number {
  if (session?.status === "running") return Math.max(0, session.endsAt - now);
  if (session?.status === "paused") return session.remaining;
  return session ? 0 : duration * 60_000;
}

function rewardSession(target: FocusTarget, duration: number, now: number, id: string | undefined): Reward | undefined {
  const { engine } = useStore.getState();
  if (!engine) return undefined;
  act({ kind: "focus_complete", statKey: target, durationMinutes: duration }, new Date(now), id);
  const after = useStore.getState().engine ?? engine;
  return { xp: creditedXp(after) - creditedXp(engine), locked: after.profile.stats[target].rankLocked };
}

const statFor = (activity: ActivityId) => activityStat(activity, useStore.getState().engine?.profile.stats);

function settle(state: FocusData, outcome: Outcome) {
  return { session: null, awaySince: null, history: [...state.history, outcome] };
}

/** A tree needs this long to come back, or half of a short session. */
const reviveMs = 5 * 60_000;

/** How withered the tree is, from 0 to 1. It starts to recover at once and takes longer for the rest. */
export function wiltAt({ activeTree, duration, session }: Pick<FocusData, "activeTree" | "duration" | "session">, now: number) {
  if (!activeTree.withered) return 0;
  if (!session) return 1;
  const passed = duration * 60_000 - focusRemaining({ duration, session }, now);
  return 1 - Math.min(1, Math.max(0, passed / Math.min(reviveMs, duration * 30_000))) ** 0.7;
}

/** A session that was given up costs nothing: the tree keeps its minutes and the next session brings it back. */
function wither(state: FocusData) {
  return { ...settle(state, { status: "withered" }), activeTree: { ...state.activeTree, withered: true as const } };
}

function advance(state: FocusData, now: number) {
  const { session, awaySince } = state;
  if (!session || session.status !== "running") return state;
  const cutoff = Math.min(now, session.endsAt);
  if (awaySince !== null && cutoff - awaySince > strictLimitMs) {
    return { ...state, ...wither(state) };
  }
  return now >= session.endsAt
    ? { ...state, session: { id: session.id, status: "ready" } as const, awaySince: null }
    : state;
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
          const sp = TREE_SPECIES[safeSeed % TREE_SPECIES.length].id;
          const mins = getSpeciesGrowthMinutes(sp);
          return { seed: safeSeed, species: sp, grownMinutes: mins, targetMinutes: mins, completedAt: 0 };
        });
  const rawActive = p.activeTree;
  const activeSpecies = rawActive && TREE_SPECIES.some((s) => s.id === rawActive.species)
    ? rawActive.species
    : currentState.activeTree.species;
  const targetMinutes = getSpeciesGrowthMinutes(activeSpecies);
  const activeTree: ActiveTree = rawActive && Number.isFinite(rawActive.seed)
    ? {
        seed: rawActive.seed,
        species: activeSpecies,
        variantIndex: typeof rawActive.variantIndex === "number" ? rawActive.variantIndex : undefined,
        grownMinutes: Math.max(0, Math.min(targetMinutes, Number(rawActive.grownMinutes) || 0)),
        targetMinutes,
        sessions: Array.isArray(rawActive.sessions) ? rawActive.sessions : undefined,
        withered: rawActive.withered,
      }
    : currentState.activeTree;
  return {
    ...currentState,
    ...p,
    duration: focusDurations.includes(p.duration as number) ? p.duration as number : currentState.duration,
    activity: isActivity(p.activity) ? p.activity : currentState.activity,
    preferredSpecies: p.preferredSpecies ?? currentState.preferredSpecies,
    activeTree,
    forest: migratedForest,
    justMatured: p.justMatured ?? null,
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
  duration: 50,
  activity: "deep",
  target: "INT",
  session: null,
  awaySince: null,
  history: [],
  preferredSpecies: "auto",
  activeTree: createActiveTree("willow", 42),
  forest: [],
  justMatured: null,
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
    if (ownedPlaces(get()).some((own) => samePlace(own, place))) set({ place });
  },
  buyPlace: (place) => {
    const state = get(), price = placePrice(state);
    if (!isUnlocked(state, place.biome) || dewOf(state) < price || ownedPlaces(state).some((own) => samePlace(own, place))) return;
    set({ bought: [...state.bought, place], spent: state.spent + price, place });
  },
  select: (selection) => {
    if (!get().session) set(selection.activity ? { ...selection, target: statFor(selection.activity) } : selection);
  },
  selectSpecies: (choice) => {
    const { session, activeTree } = get();
    if (session) return;
    set(isRooted(activeTree) ? { preferredSpecies: choice } : {
      preferredSpecies: choice,
      justMatured: null,
      activeTree: createActiveTree(pickSpecies(choice), activeTree.seed, activeTree.grownMinutes),
    });
  },
  selectVariant: (species, variantIndex, seed) => {
    const state = get();
    if (state.session) return;
    const nextTarget = getSpeciesGrowthMinutes(species);
    set({
      preferredSpecies: species,
      justMatured: null,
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
    if (session || isMysterySeed(activeTree.seed)) return;
    act({ kind: "seed_plant" });
    if (seeds() < before) set({ justMatured: null, activeTree: { ...activeTree, seed: rollMysterySeed(), variantIndex: undefined, withered: undefined } });
  },
  setActiveTreeMinutes: (minutes) => {
    const state = get();
    const clamped = Math.max(0, Math.min(state.activeTree.targetMinutes, Math.round(minutes)));
    set({
      justMatured: null,
      activeTree: { ...state.activeTree, grownMinutes: clamped },
    });
  },
  toggle: (now) => {
    const { session } = get();
    const state = advance(get(), now);
    if (state.session !== session) { set(state); return; }
    if (session?.status === "ready") return;
    const remaining = focusRemaining(state, now);
    set({
      session: {
        id: session ? session.id : newId(),
        ...(session?.status === "running" ? { status: "paused", remaining } : { status: "running", endsAt: now + remaining }),
      },
      awaySince: null,
      ...(session ? {} : { justMatured: null, target: statFor(state.activity) }),
    });
  },
  observe: (now, away) => {
    const current = get();
    const state = advance(current, now);
    const awaySince = away && state.session?.status === "running" ? state.awaySince ?? now : null;
    if (state !== current || awaySince !== state.awaySince) set({ ...state, awaySince });
  },
  abandon: (now) => {
    const state = advance(get(), now);
    if (state.session) set(wither(state));
    else if (state !== get()) set(state);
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
    const { seed, species, variantIndex, targetMinutes, sessions = [] } = state.activeTree;
    const minutes = state.activeTree.grownMinutes + state.duration;
    const fed = { seed, species, variantIndex, targetMinutes, sessions: [...sessions, { at: now, minutes: state.duration, note }] };
    if (minutes >= targetMinutes) {
      const matured: MatureTreeRecord = { ...fed, grownMinutes: targetMinutes, completedAt: now };
      set({
        ...settle(state, outcome),
        forest: [...state.forest, matured],
        justMatured: matured,
        // What the grown tree did not need feeds the next seed.
        activeTree: createActiveTree(pickSpecies(state.preferredSpecies), undefined, minutes - targetMinutes),
      });
      return;
    }
    set({ ...settle(state, outcome), justMatured: null, activeTree: { ...fed, grownMinutes: minutes } });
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
