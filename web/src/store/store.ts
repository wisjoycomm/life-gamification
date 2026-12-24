import { create } from "zustand";
import { applyAction, initialState, type Action, type EngineState, type Profile } from "../core-engine";
import { fromRow, LifeDB, toRow } from "./db";

export const db = new LifeDB();

interface Store {
  engine: EngineState | null;
  /** True when this device has no saved character yet: the shell shows onboarding. */
  fresh: boolean;
  load: (fallback: Profile) => Promise<void>;
  dispatch: (action: Action) => Promise<void>;
  /** Replace and save the local state (used by the sync worker and onboarding). */
  setEngine: (engine: EngineState) => Promise<void>;
}

export const useStore = create<Store>((set, get) => ({
  engine: null,
  fresh: false,
  async load(fallback) {
    const row = await db.snapshot.get("main");
    set({ engine: row ? fromRow(row) : initialState(fallback), fresh: !row });
  },
  async dispatch(action) {
    const cur = get().engine;
    if (!cur) throw new Error("Store not loaded");
    const next = applyAction(cur, action);
    if (next === cur) return; // duplicate clientEventId
    set({ engine: next }); // optimistic: UI first, IDB after
    await db.transaction("rw", db.snapshot, db.syncOutbox, async () => {
      await db.snapshot.put(toRow(next));
      await db.syncOutbox.put({ clientEventId: action.clientEventId, action });
    });
  },
  async setEngine(engine) {
    set({ engine, fresh: false });
    await db.snapshot.put(toRow(engine));
  },
}));
