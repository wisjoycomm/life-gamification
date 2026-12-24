import { create } from "zustand";
import { initialState, type EngineState, type Profile } from "../core-engine";
import { applyIntent, replay, type Intent } from "../core-engine/intents";
import { fromRow, LifeDB, toRow } from "./db";

export const db = new LifeDB();

interface Store {
  engine: EngineState | null;
  /** True when this device has no saved character yet: the shell shows onboarding. */
  fresh: boolean;
  /** Actions the server has not confirmed yet, oldest first. `engine` already includes them. */
  pending: Intent[];
  load: (fallback: Profile) => Promise<void>;
  dispatch: (intent: Intent) => Promise<void>;
  /** Replace and save the local state (used by onboarding and the dev panel). */
  setEngine: (engine: EngineState) => Promise<void>;
  /** Take over the server's state. Pending actions stay on top, except the `settled` ones the server answered. */
  rebase: (base: EngineState, settled?: ReadonlySet<Intent>) => Promise<void>;
}

/** Brings the disk in line with memory. Also adds rows an earlier failed write left out. */
async function save(settled: ReadonlySet<Intent> = new Set()) {
  await db.transaction("rw", db.snapshot, db.syncOutbox, async () => {
    const { engine, pending } = useStore.getState();
    if (!engine) return;
    await db.snapshot.put(toRow(engine));
    await db.syncOutbox.where("clientEventId").anyOf([...settled].map((intent) => intent.clientEventId)).delete();
    const saved = new Set(await db.syncOutbox.orderBy("clientEventId").keys());
    await db.syncOutbox.bulkAdd(pending.filter((intent) => !saved.has(intent.clientEventId))
      .map((intent) => ({ clientEventId: intent.clientEventId, intent })));
  });
}

export const useStore = create<Store>((set, get) => ({
  engine: null,
  fresh: false,
  pending: [],
  async load(fallback) {
    const [row, outbox] = await db.transaction("r", db.snapshot, db.syncOutbox, () =>
      Promise.all([db.snapshot.get("main"), db.syncOutbox.orderBy("seq").toArray()]));
    const pending = outbox.map(({ intent }) => intent);
    // Another tab may have saved its snapshot without our latest action. The outbox has both.
    set({ engine: row ? replay(fromRow(row), pending) : initialState(fallback), fresh: !row, pending });
  },
  async dispatch(intent) {
    const { engine, pending } = get();
    if (!engine) throw new Error("Store not loaded");
    const next = applyIntent(engine, intent);
    if (next === engine) return; // a repeated ID, or it earns nothing
    set({ engine: next, pending: [...pending, intent] }); // optimistic: UI first, IDB after
    await save();
  },
  async rebase(base, settled) {
    const pending = get().pending.filter((intent) => !settled?.has(intent));
    set({ engine: replay(base, pending), pending, fresh: false });
    await save(settled);
  },
  async setEngine(engine) {
    set({ engine, fresh: false });
    await db.snapshot.put(toRow(engine));
  },
}));
