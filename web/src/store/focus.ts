import { create } from "zustand";
import { persist } from "zustand/middleware";
import { creditedXp, type EngineState, type StatKey } from "../core-engine";
import { activityStat, isActivity, type ActivityId } from "../core-engine/activities";
import { focusXp, toAction } from "../core-engine/intents";
import { getSpeciesGrowthMinutes, isMysterySeed, rollMysterySeed, TREE_SPECIES, type TreeSpecies } from "../ui/focus/garden-pcg";
import { act, useStore } from "./store";

export const focusDurations = [25, 50, 90] as const;
type Duration = keyof typeof focusXp;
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
  /** The last session was given up. The minutes stay, and the next session brings the tree back. */
  withered?: true;
};

export type MatureTreeRecord = Omit<ActiveTree, "withered"> & { completedAt: number };

type Session = ({ status: "running"; endsAt: number } | { status: "paused"; remaining: number } | { status: "ready" }) & {
  /** Names the one action that ends this session, so two open tabs cannot report it twice. Older sessions have none. */
  id?: string;
};
/** XP that counted after daily caps. `locked`: the stat is at its ceiling, so XP turns into Mana. */
type Reward = { xp: number; locked: boolean };
/** Sessions saved before rewards existed have no minutes or reward, and those left before it cost WIS have no `wisLost`. */
type Outcome = { status: "grown"; target: FocusTarget; note: string; minutes?: number; reward?: Reward } | { status: "withered"; wisLost?: number };
type FocusData = {
  duration: Duration;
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
};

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

function rewardSession(target: FocusTarget, duration: Duration, now: number, id: string | undefined): Reward | undefined {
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

/** Whether giving up a session at that moment costs WIS. */
export const leavingCosts = (engine: EngineState | null, now: number) => engine !== null
  && typeof toAction({ clientEventId: "", occurredAt: new Date(now).toISOString(), kind: "focus_abandon" }, engine) === "object";

/** Reports a session that was given up. */
function wither(state: FocusData, now: number) {
  const wis = () => useStore.getState().engine?.profile.stats.WIS.value ?? 0;
  const before = wis();
  act({ kind: "focus_abandon" }, new Date(now), state.session?.id);
  return {
    ...settle(state, { status: "withered", wisLost: Math.round((before - wis()) * 10) / 10 }),
    activeTree: { ...state.activeTree, withered: true as const },
  };
}

function advance(state: FocusData, now: number) {
  const { session, awaySince } = state;
  if (!session || session.status !== "running") return state;
  const cutoff = Math.min(now, session.endsAt);
  if (awaySince !== null && cutoff - awaySince > strictLimitMs) {
    return { ...state, ...wither(state, now) };
  }
  return now >= session.endsAt
    ? { ...state, session: { id: session.id, status: "ready" } as const, awaySince: null }
    : state;
}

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
    activity: isActivity(p.activity) ? p.activity : currentState.activity,
    preferredSpecies: p.preferredSpecies ?? currentState.preferredSpecies,
    activeTree,
    forest: migratedForest,
    justMatured: p.justMatured ?? null,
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
        id: session ? session.id : crypto.randomUUID(),
        ...(session?.status === "running" ? { status: "paused", remaining } : { status: "running", endsAt: now + remaining }),
      },
      awaySince: null,
      ...(session ? {} : { justMatured: null, target: statFor(state.activity), activeTree: { ...state.activeTree, withered: undefined } }),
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
    if (state.session) set(wither(state, now));
    else if (state !== get()) set(state);
  },
  complete: (input, now = Date.now()) => {
    const state = get();
    const note = input.trim();
    if (state.session?.status !== "ready" || !note || note.length > focusNoteLimit || /[\r\n\u2028\u2029]/.test(note)) {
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
  merge: (persistedState, currentState) => ({
    ...currentState,
    ...mergeFocusData(persistedState, currentState),
  }),
}));
