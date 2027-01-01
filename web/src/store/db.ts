import Dexie, { type Table } from "dexie";
import { TEMPO_MODES, type EngineState, type Item, type Profile, type StatKey } from "../core-engine";
import { focusXp, replay, type Intent } from "../core-engine/intents";
import { ANSWER_PASS, TRIAL_PASS } from "../core-engine/scoring";
import type { Lang } from "../core-engine/text";
import type { Plan } from "./plan";
import { newId } from "./new-id";

// Map/Set are not structured-clone friendly to query, so store them as arrays.
export interface SnapshotRow {
  id: "main";
  /** Older rows have no tempo and no items. */
  profile: Omit<Profile, "tempoMode" | Item> & Partial<Pick<Profile, "tempoMode" | Item>>;
  days: [string, EngineState["days"] extends Map<string, infer D> ? D : never][];
  seen: string[];
  maintenanceDay: string;
}
/** One action the server has not confirmed yet. Without an account the rows stay, so a new account can start from them. */
export interface OutboxRow { seq?: number; clientEventId: string; intent: Intent }
/** Outbox row before database version 3: a ready-made reward instead of what the player did. */
interface OldOutboxRow {
  seq?: number;
  clientEventId: string;
  action: { kind: string; statKey: StatKey; xp?: number; occurredAt: string };
}
/** The account this device's character belongs to. */
export interface SyncRow {
  id: "main";
  account: { id: string; email: string };
  /** False after signing out, and when the server asks for a new sign-in. */
  signedIn: boolean;
  /** The account has Premium, as the server said last. Ask store/premium.ts, not this. */
  premium?: boolean;
  lastSyncAt?: string;
  /** Actions the server refused, newest first. Their XP is already taken back. */
  rejected: { intent: Intent; reason: string }[];
}
/** The daily reminder of this device (store/reminder.ts). The service worker writes it in this language. */
export interface ReminderRow { id: "main"; time: string; lang: Lang }

/** Works out what the player did from old outbox rows. A row that cannot be told apart is dropped. */
export function upgradeOutbox(rows: readonly (OutboxRow | OldOutboxRow)[], plan: Plan | null | undefined): OutboxRow[] {
  const completions = Object.values(plan?.dailyCompletions ?? {}).flat();
  const upgrade = ({ clientEventId, action }: OldOutboxRow): Intent | undefined => {
    const { statKey, xp = 0, occurredAt } = action;
    const event = { clientEventId, occurredAt };
    if (action.kind === "passedTrial") {
      return { ...event, kind: "rank_up_attempt", statKey, sessionId: `trial-${statKey}`, score: TRIAL_PASS };
    }
    const quest = completions.find((item) => item.completedAt === occurredAt && item.statKey === statKey);
    if (quest) {
      const { questId, proofType, rubricScore: score } = quest;
      return { ...event, kind: "quest_complete", questId, proofType, ...(score && { score }) };
    }
    const minutes = ([25, 50, 90] as const).find((value) => focusXp[value] === xp);
    if (minutes && (statKey === "INT" || statKey === "PROF")) return { ...event, kind: "focus_complete", statKey, durationMinutes: minutes };
    // Reverses 90 XP x 1.05 x (0.6 + 0.4 x score / 100).
    const score = Math.min(100, Math.max(ANSWER_PASS, Math.round((xp / 94.5 - 0.6) * 250)));
    return statKey === "SOUL" ? { ...event, kind: "soul_step_meta", score } : undefined;
  };
  return rows.flatMap((row) => {
    if ("intent" in row) return [row];
    const intent = upgrade(row);
    return intent ? [{ seq: row.seq, clientEventId: row.clientEventId, intent }] : [];
  });
}

/** Until version 4 the tempo was part of the plan. Takes it out and returns it as an action, so an account learns about it too. */
export function takeTempo(plan: Plan & { tempo?: unknown }): OutboxRow[] {
  const tempoMode = TEMPO_MODES.find((mode) => mode === plan.tempo);
  delete plan.tempo;
  if (!tempoMode || tempoMode === "normal") return []; // Every character starts at normal.
  const clientEventId = newId();
  return [{ clientEventId, intent: { clientEventId, occurredAt: new Date().toISOString(), kind: "tempo_change", tempoMode } }];
}

// ponytail: no auth tokens ever go in these tables; the server session is an httpOnly cookie.
export class LifeDB extends Dexie {
  snapshot!: Table<SnapshotRow, string>;
  syncOutbox!: Table<OutboxRow, number>;
  plan!: Table<Plan, string>;
  sync!: Table<SyncRow, string>;
  reminder!: Table<ReminderRow, string>;
  constructor(name = "lifeos") {
    super(name);
    this.version(1).stores({ snapshot: "id", syncOutbox: "++seq, &clientEventId" });
    this.version(2).stores({ plan: "id" });
    this.version(3).stores({ sync: "id" }).upgrade(async (tx) => {
      const outbox = tx.table("syncOutbox");
      const rows = upgradeOutbox(await outbox.orderBy("seq").toArray(), await tx.table("plan").get("main"));
      await outbox.clear();
      await outbox.bulkAdd(rows);
    });
    this.version(4).upgrade(async (tx) => {
      const plan = await tx.table("plan").get("main");
      if (!plan) return;
      const rows = takeTempo(plan);
      await tx.table("plan").put(plan);
      if (await tx.table("snapshot").get("main")) await tx.table("syncOutbox").bulkAdd(rows);
    });
    this.version(5).stores({ reminder: "id" });
  }
}

export const toRow = (s: EngineState): SnapshotRow => ({
  id: "main", profile: s.profile, days: [...s.days], seen: [...s.seen], maintenanceDay: s.maintenanceDay,
});
export const fromRow = ({ profile, days, seen, maintenanceDay }: SnapshotRow): EngineState => ({
  profile: {
    ...profile, tempoMode: profile.tempoMode ?? "normal",
    mysterySeeds: profile.mysterySeeds ?? 0, hubTickets: profile.hubTickets ?? 0,
  },
  days: new Map(days), seen: new Set(seen), maintenanceDay,
});

/** The character on the disk after its last action, and the actions the server has not confirmed. None on a device that has never opened the app. */
export const readCharacter = (db: LifeDB) => db.transaction("r", db.snapshot, db.syncOutbox, async () => {
  const [row, outbox] = await Promise.all([db.snapshot.get("main"), db.syncOutbox.orderBy("seq").toArray()]);
  const pending = outbox.map(({ intent }) => intent);
  // A tab may have saved its snapshot without the latest action of another one. The outbox has both.
  return { saved: row && replay(fromRow(row), pending), pending };
});
