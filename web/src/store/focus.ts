import { create } from "zustand";
import { persist } from "zustand/middleware";
import { creditedXp, type EngineState } from "../core-engine";
import { focusXp, toAction } from "../core-engine/intents";
import { getSpeciesGrowthMinutes, isMysterySeed, rollMysterySeed, TREE_SPECIES, type TreeSpecies } from "../ui/focus/garden-pcg";
import { act, useStore } from "./store";

export const focusDurations = [25, 50, 90] as const;
type Duration = keyof typeof focusXp;
export type FocusTarget = "INT" | "PROF";
export const strictLimitMs = 25_000;
export const focusNoteLimit = 240;

export type ActiveTree = {
  seed: number;
  species: TreeSpecies;
  variantIndex?: number;
  grownMinutes: number;
  targetMinutes: number;
};

export type MatureTreeRecord = {
  seed: number;
  species: TreeSpecies;
  variantIndex?: number;
  grownMinutes: number;
  targetMinutes: number;
  completedAt: number;
};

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
  select: (selection: Partial<Pick<FocusData, "duration" | "target">>) => void;
  selectSpecies: (choice: TreeSpecies | "auto") => void;
  selectVariant: (species: TreeSpecies, variantIndex: number, seed?: number) => void;
  rollTreeSeed: () => void;
  /** Uses up a Mystery Seed: the tree keeps its minutes and gets a form and colors that nothing else gives. */
  plantMysterySeed: () => void;
  setActiveTreeMinutes: (minutes: number) => void;
  toggle: (now: number) => void;
  observe: (now: number, away: boolean) => void;
  abandon: (now: number) => void;
  complete: (note: string, now?: number) => void;
}

function createActiveTree(species?: TreeSpecies, seed?: number): ActiveTree {
  const resolved = species ?? TREE_SPECIES[Math.floor(Math.random() * TREE_SPECIES.length)].id;
  const resolvedSeed = seed ?? Math.floor(Math.random() * 0x7fffffff) + 1;
  return {
    seed: resolvedSeed,
    species: resolved,
    grownMinutes: 0,
    targetMinutes: getSpeciesGrowthMinutes(resolved),
  };
}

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
  return settle(state, { status: "withered", wisLost: Math.round((before - wis()) * 10) / 10 });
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
      }
    : currentState.activeTree;
  return {
    ...currentState,
    ...p,
    preferredSpecies: p.preferredSpecies ?? currentState.preferredSpecies,
    activeTree,
    forest: migratedForest,
    justMatured: p.justMatured ?? null,
  };
}

// ponytail: the server trusts the reported session up to its daily limits; the server Focus timer needs a connection from start to end.
export const useFocusStore = create<FocusStore>()(persist((set, get) => ({
  duration: 50,
  target: "INT",
  session: null,
  awaySince: null,
  history: [],
  preferredSpecies: "auto",
  activeTree: createActiveTree("willow", 42),
  forest: [],
  justMatured: null,
  select: (selection) => { if (!get().session) set(selection); },
  selectSpecies: (choice) => {
    const state = get();
    if (state.session) return;
    const nextSpecies: TreeSpecies = choice === "auto"
      ? TREE_SPECIES[Math.floor(Math.random() * TREE_SPECIES.length)].id
      : choice;
    const nextTarget = getSpeciesGrowthMinutes(nextSpecies);
    set({
      preferredSpecies: choice,
      justMatured: null,
      activeTree: {
        ...state.activeTree,
        species: nextSpecies,
        variantIndex: undefined,
        targetMinutes: nextTarget,
        grownMinutes: Math.min(state.activeTree.grownMinutes, Math.max(0, nextTarget - 1)),
      },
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
  rollTreeSeed: () => {
    const state = get();
    if (state.session) return;
    // A tree from a Mystery Seed stays one.
    const nextSeed = isMysterySeed(state.activeTree.seed) ? rollMysterySeed() : Math.floor(Math.random() * 0x7fffffff) + 1;
    if (state.justMatured) {
      const nextSpecies = state.preferredSpecies === "auto"
        ? TREE_SPECIES[Math.floor(Math.random() * TREE_SPECIES.length)].id
        : state.preferredSpecies;
      set({
        justMatured: null,
        activeTree: createActiveTree(nextSpecies, nextSeed),
      });
      return;
    }
    const nextSpecies = state.activeTree.grownMinutes === 0 && state.preferredSpecies === "auto"
      ? TREE_SPECIES[Math.floor(Math.random() * TREE_SPECIES.length)].id
      : state.activeTree.species;
    const nextTarget = getSpeciesGrowthMinutes(nextSpecies);
    set({
      activeTree: {
        ...state.activeTree,
        seed: nextSeed,
        species: nextSpecies,
        variantIndex: undefined,
        targetMinutes: nextTarget,
        grownMinutes: Math.min(state.activeTree.grownMinutes, Math.max(0, nextTarget - 1)),
      },
    });
  },
  plantMysterySeed: () => {
    const { session, activeTree } = get();
    const seeds = () => useStore.getState().engine?.profile.mysterySeeds ?? 0;
    const before = seeds();
    if (session || isMysterySeed(activeTree.seed)) return;
    act({ kind: "seed_plant" });
    if (seeds() < before) set({ justMatured: null, activeTree: { ...activeTree, seed: rollMysterySeed(), variantIndex: undefined } });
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
      justMatured: session ? state.justMatured : null,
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
    const nextMinutes = state.activeTree.grownMinutes + state.duration;
    if (nextMinutes >= state.activeTree.targetMinutes) {
      const matured: MatureTreeRecord = {
        seed: state.activeTree.seed,
        species: state.activeTree.species,
        variantIndex: state.activeTree.variantIndex,
        grownMinutes: state.activeTree.targetMinutes,
        targetMinutes: state.activeTree.targetMinutes,
        completedAt: now,
      };
      const nextSpecies = state.preferredSpecies === "auto"
        ? TREE_SPECIES[Math.floor(Math.random() * TREE_SPECIES.length)].id
        : state.preferredSpecies;
      set({
        ...settle(state, outcome),
        forest: [...state.forest, matured],
        justMatured: matured,
        activeTree: createActiveTree(nextSpecies),
      });
      return;
    }
    set({
      ...settle(state, outcome),
      justMatured: null,
      activeTree: { ...state.activeTree, grownMinutes: nextMinutes },
    });
  },
}), {
  name: "lifeos-focus",
  skipHydration: true,
  merge: (persistedState, currentState) => ({
    ...currentState,
    ...mergeFocusData(persistedState, currentState),
  }),
}));
