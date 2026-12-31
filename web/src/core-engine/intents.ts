import {
  applyAction, isToday, MAX_STAT, settle, STAT_KEYS, TEMPO_MODES, weekQuotas,
  type Action, type EngineState, type StatKey, type TempoMode,
} from "./index";
import { findQuest } from "./quest-generator";
import { ANSWER_PASS, calculateActionXp, PROOF_MULTIPLIER, TRIAL_PASS, type ProofType } from "./scoring";

/** How long a Focus Garden session may be: 10 to 90 minutes in steps of 5. The app offers fewer; saved data and older versions have the rest. */
export const focusDurations: readonly number[] = Array.from({ length: 17 }, (_, i) => 10 + i * 5);
/** Stat-XP for one finished Focus Garden session, by minutes: 4 for each. Daily caps in the engine still apply. */
export const focusXp: Readonly<Record<number, number>> = Object.fromEntries(focusDurations.map((minutes) => [minutes, minutes * 4]));

/**
 * What the player did, never what it is worth. The app applies an intent at once and the server applies it again;
 * each works out the XP from the stat at that moment. Written notes and answers stay on the device.
 */
export type Intent = { clientEventId: string; occurredAt: string } & (
  | { kind: "quest_complete"; questId: string; proofType: ProofType; score?: number }
  | { kind: "focus_complete"; statKey: StatKey; durationMinutes: number }
  | { kind: "soul_step_meta"; score: number }
  | { kind: "rank_up_attempt"; statKey: StatKey; sessionId: string; score: number }
  /** A Focus session that was given up or left for too long. */
  | { kind: "focus_abandon" }
  | { kind: "tempo_change"; tempoMode: TempoMode }
  /** `day` is today on the player's own calendar. */
  | { kind: "rest_day_activate"; day: string }
  | { kind: "seed_plant" }
);

/** Why an intent does nothing. The server has a few more reasons (.docs/data-contracts.md). */
type Rejection = "invalid" | "unknown_quest" | "not_locked" | "no_effect";

const passes = (mark: number, score: number | undefined): score is number =>
  Number.isInteger(score) && score! >= mark && score! <= 100;

/** Keep in step with Resolve in server/internal/engine/rewards.go. spec/intent-vectors.json and day-vectors.json test both. */
export function toAction(intent: Intent, { profile, days, maintenanceDay }: EngineState): Action | Rejection {
  const { clientEventId, occurredAt } = intent;
  switch (intent.kind) {
    case "quest_complete": {
      const { proofType, score } = intent;
      const quest = findQuest(intent.questId);
      if (!quest) return "unknown_quest";
      const needsAnswer = Boolean(quest.promptQuestion) && proofType !== "self_check";
      if (!Object.hasOwn(PROOF_MULTIPLIER, proofType) || (needsAnswer && !passes(ANSWER_PASS, score))) return "invalid";
      const { rawXp: xp, micro } = calculateActionXp({
        tier: quest.tier, proofType, statValue: profile.stats[quest.statKey].value, quality: needsAnswer ? score! / 100 : 1,
      });
      // One item a day on the player's own calendar, which the quest carries in its ID.
      const day = intent.questId.slice(0, 10);
      const gift = quest.item && isToday(day, occurredAt) && !days.get(day)?.item ? { item: quest.item, day } : undefined;
      return { clientEventId, occurredAt, kind: "award", statKey: quest.statKey, xp, micro, minutes: quest.minutes, gift };
    }
    case "focus_complete": {
      const { statKey, durationMinutes } = intent;
      if (!Object.hasOwn(focusXp, durationMinutes) || !STAT_KEYS.includes(statKey)) return "invalid";
      return { clientEventId, occurredAt, kind: "award", statKey, xp: focusXp[durationMinutes], micro: false, minutes: Number(durationMinutes) };
    }
    case "soul_step_meta": {
      if (!passes(ANSWER_PASS, intent.score)) return "invalid";
      const { rawXp: xp } = calculateActionXp({
        tier: "standard", proofType: "quiz_rubric", statValue: profile.stats.SOUL.value, quality: intent.score / 100,
      });
      return { clientEventId, occurredAt, kind: "award", statKey: "SOUL", xp, micro: false };
    }
    case "rank_up_attempt": {
      const { statKey } = intent;
      if (!STAT_KEYS.includes(statKey) || !intent.sessionId || !passes(TRIAL_PASS, intent.score)) return "invalid";
      const { rankLocked, rankCeiling } = profile.stats[statKey];
      return rankLocked && rankCeiling < MAX_STAT ? { clientEventId, occurredAt, kind: "passedTrial", statKey } : "not_locked";
    }
    case "focus_abandon": {
      const { value, rankCeiling } = profile.stats.WIS;
      // It never costs a level or a rank, and a bad day costs only once.
      const spared = value <= Math.max(profile.level, rankCeiling - 1) || days.get(new Date(occurredAt).toISOString().slice(0, 10))?.lapse;
      return spared ? "no_effect" : { clientEventId, occurredAt, kind: "lapse" };
    }
    case "tempo_change": {
      const { tempoMode } = intent;
      if (!TEMPO_MODES.includes(tempoMode)) return "invalid";
      return tempoMode === profile.tempoMode ? "no_effect" : { clientEventId, occurredAt, kind: "tempo", tempoMode };
    }
    case "rest_day_activate": {
      const { day } = intent;
      if (!isToday(day, occurredAt)) return "invalid";
      const { done, target } = weekQuotas(days, day).restDays;
      const free = day > maintenanceDay && !days.get(day)?.rest && done < target;
      return free ? { clientEventId, occurredAt, kind: "rest", day } : "no_effect";
    }
    case "seed_plant": return profile.mysterySeeds > 0 ? { clientEventId, occurredAt, kind: "plant" } : "no_effect";
    default: return "invalid";
  }
}

/** Closes the days before the intent, then applies it. Returns the same state when it does nothing or was applied before. */
export function applyIntent(state: EngineState, intent: Intent): EngineState {
  if (state.seen.has(intent.clientEventId)) return state;
  const settled = settle(state, intent.occurredAt);
  const action = toAction(intent, settled);
  return typeof action === "string" ? state : applyAction(settled, action);
}

/** Puts actions the server has not confirmed yet on top of the state it sent. */
export const replay = (base: EngineState, pending: readonly Intent[]) => pending.reduce(applyIntent, base);
