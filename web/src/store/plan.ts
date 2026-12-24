import { create } from "zustand";
import type { MaintenancePlan, Profile, StatKey } from "../core-engine";
import { generateDailyDeck, type DailyQuest } from "../core-engine/quest-generator";
import {
  calculateActionXp,
  evaluateRubricAnswer,
  type ProofType,
  type RubricResult,
} from "../core-engine/scoring";
import type { LangText } from "../core-engine/text";
import { db, useStore } from "./store";

export const questIds = ["focus", "run", "friend", "vow"] as const;
type QuestId = (typeof questIds)[number];
type Tempo = MaintenancePlan["tempoMode"];
type QuestProgress = { doneOn?: string; scheduledFor?: string };

export interface DailyQuestCompletion {
  questId: string;
  statKey: StatKey;
  slot: DailyQuest["slot"];
  proofType: ProofType;
  xpAwarded: number;
  durationMinutes?: number;
  rubricScore?: number;
  note?: string;
  completedAt: string;
}

export interface Plan {
  id: "main";
  tempo: Tempo;
  cheatDay?: string;
  quests: Record<QuestId, QuestProgress>;
  logs: { day: string; text: string }[];
  dailyCompletions?: Record<string, DailyQuestCompletion[]>;
  mysteryRevealedDay?: string;
  rerollNonce?: number;
  /** Minutes from finished Focus Garden sessions, by local day. */
  focusMinutes?: Record<string, number>;
  playerName?: string;
  /** Axes picked by the onboarding quiz. */
  focusAxes?: StatKey[];
}

export const playerNameLimit = 40;

export function localDay(date: Date, offset = 0) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

function week(date: Date) {
  return localDay(date, -((date.getDay() + 6) % 7));
}

function emptyPlan(): Plan {
  return { id: "main", tempo: "normal", quests: { focus: {}, run: {}, friend: {}, vow: {} }, logs: [] };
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
  let extraPhys = 0;
  let extraFocusMin = 0;
  let extraFriends = 0;
  if (plan.dailyCompletions) {
    for (const [day, list] of Object.entries(plan.dailyCompletions)) {
      if (day < start || day > end) continue;
      for (const item of list) {
        if (item.statKey === "STR" || item.statKey === "END" || item.statKey === "DEX") extraPhys += 1;
        else if (item.statKey === "INT" || item.statKey === "PROF") extraFocusMin += item.durationMinutes ?? 25;
        else if (item.statKey === "CHA") extraFriends += 1;
      }
    }
  }
  for (const [day, minutes] of Object.entries(plan.focusMinutes ?? {})) {
    if (day >= start && day <= end) extraFocusMin += minutes;
  }
  return {
    physicalSessions: { done: extraPhys, target: 3 },
    focusMinutes: { done: done("focus") * 50 + extraFocusMin, target: 480 },
    friendTouchpoints: { done: done("friend") + extraFriends, target: 3 },
    restDays: { done: 0, target: 2 },
  };
}

/** Today's quests for this plan. Plan and the desktop preview must show the same deck. */
export function planDeck(plan: Plan, profile: Profile, now: Date) {
  const { physicalSessions, focusMinutes, friendTouchpoints } = weeklyQuota(plan, now);
  return generateDailyDeck({
    profile,
    dayKey: localDay(now),
    tempo: plan.tempo,
    quotas: { physicalSessions, focusMinutes, friendTouchpoints },
    focusAxes: plan.focusAxes,
    salt: plan.rerollNonce ?? 0,
  });
}

export interface CompleteDailyResult {
  ok: boolean;
  xpAwarded: number;
  rubric?: RubricResult;
  reason?: LangText;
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
  completeDailyQuest: (
    quest: DailyQuest,
    input?: { proofType?: ProofType; answerText?: string },
    now?: Date,
  ) => Promise<CompleteDailyResult>;
  revealMysteryCard: (now?: Date) => void;
  rerollDailyDeck: () => void;
  logFocus: (minutes: number, now?: Date) => void;
  setPlayer: (player: { name?: string; focusAxes?: StatKey[] }) => void;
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
        .then((plan) => set({ plan: plan ?? emptyPlan(), error: null }))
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
    revealMysteryCard: (now = new Date()) => update((plan) => {
      const day = localDay(now);
      return plan.mysteryRevealedDay === day ? plan : { ...plan, mysteryRevealedDay: day };
    }),
    logFocus: (minutes, now = new Date()) => update((plan) => {
      const day = localDay(now);
      return { ...plan, focusMinutes: { ...plan.focusMinutes, [day]: (plan.focusMinutes?.[day] ?? 0) + minutes } };
    }),
    setPlayer: ({ name, focusAxes }) => update((plan) => ({
      ...plan,
      ...(name !== undefined && { playerName: name.trim().slice(0, playerNameLimit) || undefined }),
      ...(focusAxes && { focusAxes }),
    })),
    rerollDailyDeck: () => update((plan) => ({
      ...plan,
      rerollNonce: (plan.rerollNonce ?? 0) + 1,
    })),
    async completeDailyQuest(quest, input = {}, now = new Date()) {
      const plan = get().plan;
      if (!plan) return { ok: false, xpAwarded: 0, reason: { en: "The plan has not loaded yet.", vi: "Chưa tải được kế hoạch." } };
      const day = localDay(now);
      const existing = plan.dailyCompletions?.[day] ?? [];
      if (existing.some((item) => item.questId === quest.id)) {
        return { ok: false, xpAwarded: 0, reason: { en: "This quest is already done today.", vi: "Nhiệm vụ này đã hoàn thành hôm nay." } };
      }

      const proofType = input.proofType ?? quest.proofType;
      const answerText = input.answerText?.trim() ?? "";
      let rubric: RubricResult | undefined;
      let quality = 1;

      if (quest.promptQuestion && proofType !== "self_check") {
        rubric = evaluateRubricAnswer(answerText);
        if (!rubric.passed) {
          return { ok: false, xpAwarded: 0, rubric, reason: rubric.feedback };
        }
        quality = rubric.quality;
      }

      const engine = useStore.getState().engine;
      const statValue = engine?.profile.stats[quest.statKey].value ?? 1;
      const xpRes = calculateActionXp({
        tier: quest.tier,
        proofType,
        statValue,
        quality,
      });

      const entry: DailyQuestCompletion = {
        questId: quest.id,
        statKey: quest.statKey,
        slot: quest.slot,
        proofType,
        xpAwarded: xpRes.rawXp,
        durationMinutes: quest.durationMinutes,
        rubricScore: rubric?.score,
        note: answerText || undefined,
        completedAt: now.toISOString(),
      };

      update((cur) => {
        const list = cur.dailyCompletions?.[day] ?? [];
        return {
          ...cur,
          dailyCompletions: {
            ...(cur.dailyCompletions ?? {}),
            [day]: [...list, entry],
          },
        };
      });

      if (engine && xpRes.rawXp > 0) {
        try {
          await useStore.getState().dispatch({
            clientEventId: crypto.randomUUID(),
            occurredAt: now.toISOString(),
            kind: "quest_complete",
            questId: quest.id,
            proofType,
            ...(rubric && { score: rubric.score }),
          });
        } catch {
          // Keep local plan completion even if store dispatch fails in isolated state
        }
      }

      return { ok: true, xpAwarded: xpRes.rawXp, rubric };
    },
  };
});
