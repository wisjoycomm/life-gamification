import { create } from "zustand";
import { persist } from "zustand/middleware";

export const focusDurations = [25, 50, 90] as const;
type Duration = (typeof focusDurations)[number];
export type FocusTarget = "INT" | "PROF";
export const strictLimitMs = 25_000;
export const focusNoteLimit = 240;

type Session = { status: "running"; endsAt: number } | { status: "paused"; remaining: number } | { status: "ready" };
type Outcome = { status: "grown"; target: FocusTarget; note: string } | { status: "withered"; wisDelta: -0.1 };
type FocusData = { duration: Duration; target: FocusTarget; session: Session | null; awaySince: number | null; history: Outcome[] };

interface FocusStore extends FocusData {
  select: (selection: Partial<Pick<FocusData, "duration" | "target">>) => void;
  toggle: (now: number) => void;
  observe: (now: number, away: boolean) => void;
  abandon: (now: number) => void;
  complete: (note: string) => void;
}

export function focusRemaining({ session, duration }: Pick<FocusData, "session" | "duration">, now: number): number {
  if (session?.status === "running") return Math.max(0, session.endsAt - now);
  if (session?.status === "paused") return session.remaining;
  return session ? 0 : duration * 60_000;
}

function settle(state: FocusData, outcome: Outcome) {
  return { session: null, awaySince: null, history: [...state.history, outcome] };
}

function advance(state: FocusData, now: number) {
  const { session, awaySince } = state;
  if (!session || session.status === "ready") return state;
  const cutoff = session.status === "running" ? Math.min(now, session.endsAt) : now;
  if (awaySince !== null && cutoff - awaySince > strictLimitMs) {
    return { ...state, ...settle(state, { status: "withered", wisDelta: -0.1 }) };
  }
  return session.status === "running" && now >= session.endsAt
    ? { ...state, session: { status: "ready" } as const, awaySince: null }
    : state;
}

// ponytail: outcomes are local records; apply stat changes only through server-authoritative Focus intents.
export const useFocusStore = create<FocusStore>()(persist((set, get) => ({
  duration: 50,
  target: "INT",
  session: null,
  awaySince: null,
  history: [],
  select: (selection) => { if (!get().session) set(selection); },
  toggle: (now) => {
    const { session } = get();
    const state = advance(get(), now);
    if (state.session !== session) { set(state); return; }
    if (session?.status === "ready") return;
    const remaining = focusRemaining(state, now);
    set({ session: session?.status === "running"
      ? { status: "paused", remaining }
      : { status: "running", endsAt: now + remaining } });
  },
  observe: (now, away) => {
    const current = get();
    const state = advance(current, now);
    const awaySince = away && state.session && state.session.status !== "ready" ? state.awaySince ?? now : null;
    if (state !== current || awaySince !== state.awaySince) set({ ...state, awaySince });
  },
  abandon: (now) => {
    const state = advance(get(), now);
    if (state.session) set(settle(state, { status: "withered", wisDelta: -0.1 }));
    else if (state !== get()) set(state);
  },
  complete: (input) => {
    const state = get();
    const note = input.trim();
    if (state.session?.status === "ready" && note && note.length <= focusNoteLimit && !/[\r\n\u2028\u2029]/.test(note)) {
      set(settle(state, { status: "grown", target: state.target, note }));
    }
  },
}), { name: "lifeos-focus", skipHydration: true }));
