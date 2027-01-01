import { create } from "zustand";
import { initialState, settle, type EngineState, type Profile } from "../core-engine";
import { applyIntent, replay, type Intent } from "../core-engine/intents";
import { LifeDB, readCharacter, toRow } from "./db";
import { newId } from "./new-id";

export const db = new LifeDB();

interface Store {
  /** The character now: `saved` with every day closed that is over. The screens show this one. */
  engine: EngineState | null;
  /** The character after its last action. Only this one goes to the disk, so a wrong clock costs nothing until the player acts. */
  saved: EngineState | null;
  /** True when this device has no saved character yet: the shell makes one. */
  fresh: boolean;
  /** Actions the server has not confirmed yet, oldest first. `saved` already includes them. */
  pending: Intent[];
  load: (fallback: Profile) => Promise<void>;
  dispatch: (intent: Intent) => Promise<void>;
  /** Closes the days that ended since the last look. */
  look: () => void;
  /** Replace and save the local state (used for a new character and by the dev panel). */
  setEngine: (engine: EngineState) => Promise<void>;
  /** Take over the server's state. Pending actions stay on top, except the `settled` ones the server answered. */
  rebase: (base: EngineState, settled?: ReadonlySet<Intent>) => Promise<void>;
}

const shown = (saved: EngineState) => ({ saved, engine: settle(saved, new Date().toISOString()) });

/** Brings the disk in line with memory. Also adds rows an earlier failed write left out. */
async function save(settled: ReadonlySet<Intent> = new Set()) {
  await db.transaction("rw", db.snapshot, db.syncOutbox, async () => {
    const { saved: character, pending } = useStore.getState();
    if (!character) return;
    await db.snapshot.put(toRow(character));
    await db.syncOutbox.where("clientEventId").anyOf([...settled].map((intent) => intent.clientEventId)).delete();
    const saved = new Set(await db.syncOutbox.orderBy("clientEventId").keys());
    await db.syncOutbox.bulkAdd(pending.filter((intent) => !saved.has(intent.clientEventId))
      .map((intent) => ({ clientEventId: intent.clientEventId, intent })));
  });
}

export const useStore = create<Store>((set, get) => ({
  engine: null,
  saved: null,
  fresh: false,
  pending: [],
  async load(fallback) {
    const { saved, pending } = await readCharacter(db);
    set({ ...shown(saved ?? initialState(fallback)), fresh: !saved, pending });
  },
  async dispatch(intent) {
    const { saved, pending } = get();
    if (!saved) throw new Error("Store not loaded");
    const next = applyIntent(saved, intent);
    if (next === saved) return; // a repeated ID, or it does nothing
    set({ ...shown(next), pending: [...pending, intent] }); // optimistic: UI first, IDB after
    await save();
  },
  look() {
    const { saved, engine } = get();
    const next = saved && shown(saved);
    if (next && next.engine.maintenanceDay !== engine?.maintenanceDay) set(next);
  },
  async rebase(base, settled) {
    const pending = get().pending.filter((intent) => !settled?.has(intent));
    set({ ...shown(replay(base, pending)), pending, fresh: false });
    await save(settled);
  },
  async setEngine(engine) {
    set({ ...shown(engine), fresh: false });
    await db.snapshot.put(toRow(engine));
  },
}));

type What = Intent extends infer I ? I extends Intent ? Omit<I, "clientEventId" | "occurredAt"> : never : never;
/** Applies something the player does at this moment. The screens show it at once; the next action retries a failed write. */
export function act(what: What, now = new Date(), clientEventId: string = newId()) {
  const intent = { clientEventId, occurredAt: now.toISOString(), ...what } as Intent;
  void useStore.getState().dispatch(intent).catch(() => {});
}
