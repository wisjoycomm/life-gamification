import { create } from "zustand";
import type { MaintenancePlan } from "../core-engine";
import { db } from "./store";

export const questIds = ["focus", "run", "friend", "vow"] as const;
type QuestId = (typeof questIds)[number];
type Tempo = MaintenancePlan["tempoMode"];
type QuestProgress = { doneOn?: string; scheduledFor?: string };

export interface Plan {
  id: "main";
  tempo: Tempo;
  cheatDay?: string;
  sampleWeek: string;
  quests: Record<QuestId, QuestProgress>;
  logs: { day: string; text: string }[];
}

export function localDay(date: Date, offset = 0) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

function week(date: Date) {
  return localDay(date, -((date.getDay() + 6) % 7));
}

// ponytail: the S2 sample supplies the first checklist. Replace its sample progress with catalog and verified activity data when available.
function samplePlan(now: Date): Plan {
  return {
    id: "main", tempo: "normal", sampleWeek: week(now),
    quests: { focus: { doneOn: localDay(now) }, run: { doneOn: localDay(now) }, friend: {}, vow: {} }, logs: [],
  };
}

export function cheatDayStatus(plan: Plan, now: Date) {
  return plan.cheatDay === localDay(now) ? "active" : plan.cheatDay && plan.cheatDay >= week(now) ? "used" : "available";
}

export function weeklyQuota(plan: Plan, now: Date) {
  const start = week(now);
  const end = localDay(now);
  const done = (id: QuestId) => {
    const day = plan.quests[id].doneOn;
    return day && day >= start && day <= end ? 1 : 0;
  };
  const sample = plan.sampleWeek === start;
  return {
    physicalSessions: { done: sample ? 2 : 0, target: 3 },
    focusMinutes: { done: (sample ? 340 : 0) + done("focus") * 50, target: 480 },
    friendTouchpoints: { done: (sample ? 2 : 0) + done("friend"), target: 3 },
    restDays: { done: sample ? 1 : 0, target: 2 },
  };
}

interface PlanStore {
  plan: Plan | null;
  error: "load" | "save" | null;
  load: (now?: Date) => Promise<void>;
  save: () => Promise<void>;
  setTempo: (tempo: Tempo) => void;
  useCheatDay: (now?: Date) => void;
  complete: (id: QuestId, now?: Date) => void;
  reschedule: (now?: Date) => void;
  log: (text: string, now?: Date) => boolean;
}

let loading: Promise<void> | undefined;

export const usePlanStore = create<PlanStore>((set, get) => {
  function update(change: (plan: Plan) => Plan) {
    const current = get().plan;
    if (!current) return false;
    const next = change(current);
    if (next === current) return false;
    set({ plan: next });
    void get().save();
    return true;
  }

  return {
    plan: null, error: null,
    async load(now = new Date()) {
      if (get().plan) return;
      loading ??= db.plan.get("main")
        .then((plan) => set({ plan: plan ?? samplePlan(now), error: null }))
        .catch(() => set({ error: "load" }))
        .finally(() => { loading = undefined; });
      await loading;
    },
    async save() {
      const plan = get().plan;
      if (!plan) return;
      try {
        await db.plan.put(plan);
        set({ error: null });
      } catch {
        set({ error: "save" });
      }
    },
    setTempo: (tempo) => update((plan) => plan.tempo === tempo ? plan : { ...plan, tempo }),
    useCheatDay: (now = new Date()) => update((plan) => cheatDayStatus(plan, now) === "available"
      ? { ...plan, cheatDay: localDay(now) } : plan),
    complete: (id, now = new Date()) => update((plan) => {
      const day = localDay(now);
      const quest = plan.quests[id];
      if (id === "run" || quest.doneOn || (quest.scheduledFor && quest.scheduledFor > day)) return plan;
      return { ...plan, quests: { ...plan.quests, [id]: { doneOn: day } } };
    }),
    reschedule: (now = new Date()) => update((plan) => {
      const { friend } = plan.quests;
      if (friend.doneOn || (friend.scheduledFor && friend.scheduledFor > localDay(now))) return plan;
      return { ...plan, quests: { ...plan.quests, friend: { scheduledFor: localDay(now, 1) } } };
    }),
    log: (text, now = new Date()) => {
      const note = text.trim();
      return note.length > 0 && note.length <= 200 && update((plan) => ({
        ...plan, logs: [...plan.logs, { day: localDay(now), text: note }],
      }));
    },
  };
});
