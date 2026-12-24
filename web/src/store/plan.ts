import { create } from "zustand";
import { weekQuotas, type EngineState, type Item, type StatKey } from "../core-engine";
import { generateDailyDeck, type DailyQuest } from "../core-engine/quest-generator";
import {
  calculateActionXp,
  evaluateRubricAnswer,
  type ProofType,
  type RubricResult,
} from "../core-engine/scoring";
import type { LangText } from "../core-engine/text";
import { act, db, useStore } from "./store";

export const questIds = ["focus", "run", "friend", "vow"] as const;
type QuestId = (typeof questIds)[number];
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
  cheatDay?: string;
  quests: Record<QuestId, QuestProgress>;
  logs: { day: string; text: string }[];
  dailyCompletions?: Record<string, DailyQuestCompletion[]>;
  mysteryRevealedDay?: string;
  rerollNonce?: number;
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
  return { id: "main", quests: { focus: {}, run: {}, friend: {}, vow: {} }, logs: [] };
}

export function cheatDayStatus(plan: Plan, now: Date) {
  return plan.cheatDay === localDay(now) ? "active" : plan.cheatDay && plan.cheatDay >= week(now) ? "used" : "available";
}

/** What the last seven days did for the goals that keep stats from rusting. */
export function weekOf({ days }: EngineState, now: Date) {
  // Actions count on their UTC day, a Rest Day on the player's own. The later one includes both.
  const today = [localDay(now), now.toISOString().slice(0, 10)].sort()[1];
  return weekQuotas(days, today);
}

/** Today's quests for this plan. Every screen must show the same deck. */
export function planDeck(plan: Plan, engine: EngineState, now: Date) {
  return generateDailyDeck({
    profile: engine.profile,
    dayKey: localDay(now),
    tempo: engine.profile.tempoMode,
    quotas: weekOf(engine, now),
    focusAxes: plan.focusAxes,
    salt: plan.rerollNonce ?? 0,
  });
}

/** What a Mystery Card still gives, or gave. The card gives one item a day, so a day that already did promises nothing. */
export const cardItem = (card: DailyQuest, done: boolean, { days }: EngineState, day: string) =>
  done === Boolean(days.get(day)?.item) ? card.item : undefined;

export interface CompleteDailyResult {
  ok: boolean;
  xpAwarded: number;
  rubric?: RubricResult;
  /** What the Mystery Card held. */
  item?: Item;
  reason?: LangText;
}

interface PlanStore {
  plan: Plan | null;
  error: "load" | "save" | null;
  load: (now?: Date) => Promise<void>;
  save: () => Promise<void>;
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

      const items = () => (quest.item && useStore.getState().engine?.profile[quest.item]) ?? 0;
      const before = items();
      if (engine) act({ kind: "quest_complete", questId: quest.id, proofType, ...(rubric && { score: rubric.score }) }, now);
      return { ok: true, xpAwarded: xpRes.rawXp, rubric, item: items() > before ? quest.item : undefined };
    },
  };
});
