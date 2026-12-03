import Dexie, { type Table } from "dexie";
import type { Action, EngineState, Profile } from "../core-engine";
import type { Plan } from "./plan";

// Map/Set are not structured-clone friendly to query, so store them as arrays.
export interface SnapshotRow {
  id: "main";
  profile: Profile;
  days: [string, EngineState["days"] extends Map<string, infer D> ? D : never][];
  seen: string[];
  maintenanceDay: string;
}
export interface OutboxRow { seq?: number; clientEventId: string; action: Action }

// ponytail: no auth tokens ever go in these tables; the server session is an httpOnly cookie.
export class LifeDB extends Dexie {
  snapshot!: Table<SnapshotRow, string>;
  syncOutbox!: Table<OutboxRow, number>;
  plan!: Table<Plan, string>;
  constructor(name = "lifeos") {
    super(name);
    this.version(1).stores({ snapshot: "id", syncOutbox: "++seq, &clientEventId" });
    this.version(2).stores({ plan: "id" });
  }
}

export const toRow = (s: EngineState): SnapshotRow => ({
  id: "main", profile: s.profile, days: [...s.days], seen: [...s.seen], maintenanceDay: s.maintenanceDay,
});
export const fromRow = (r: SnapshotRow): EngineState => ({
  profile: r.profile, days: new Map(r.days), seen: new Set(r.seen), maintenanceDay: r.maintenanceDay,
});
