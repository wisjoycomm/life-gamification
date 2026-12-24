import { applyAction, MAX_STAT, STAT_KEYS, type Action, type EngineState, type Profile, type StatKey } from "./index";
import { findQuest } from "./quest-generator";
import { ANSWER_PASS, calculateActionXp, PROOF_MULTIPLIER, TRIAL_PASS, type ProofType } from "./scoring";

/** Stat-XP for one finished Focus Garden session, by minutes. Daily caps in the engine still apply. */
export const focusXp = { 25: 100, 50: 200, 90: 360 } as const;

/**
 * What the player did, never what it is worth. The app applies an intent at once and the server applies it again;
 * each works out the XP from the stat at that moment. Written notes and answers stay on the device.
 */
export type Intent = { clientEventId: string; occurredAt: string } & (
  | { kind: "quest_complete"; questId: string; proofType: ProofType; score?: number }
  | { kind: "focus_complete"; statKey: "INT" | "PROF"; durationMinutes: keyof typeof focusXp }
  | { kind: "soul_step_meta"; score: number }
  | { kind: "rank_up_attempt"; statKey: StatKey; sessionId: string; score: number }
);

/** Why an intent earns nothing. The server has a few more reasons (.docs/data-contracts.md). */
type Rejection = "invalid" | "unknown_quest" | "not_locked";

const passes = (mark: number, score: number | undefined): score is number =>
  Number.isInteger(score) && score! >= mark && score! <= 100;

/** Keep in step with Resolve in server/internal/engine/rewards.go. spec/intent-vectors.json tests both. */
export function toAction(intent: Intent, profile: Profile): Action | Rejection {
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
      return { clientEventId, occurredAt, kind: "award", statKey: quest.statKey, xp, micro };
    }
    case "focus_complete": {
      const { statKey, durationMinutes } = intent;
      if (!Object.hasOwn(focusXp, durationMinutes) || (statKey !== "INT" && statKey !== "PROF")) return "invalid";
      return { clientEventId, occurredAt, kind: "award", statKey, xp: focusXp[durationMinutes], micro: false };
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
    default: return "invalid";
  }
}

/** Returns the same state when the intent earns nothing or was applied before. */
export function applyIntent(state: EngineState, intent: Intent): EngineState {
  const action = toAction(intent, state.profile);
  return typeof action === "string" ? state : applyAction(state, action);
}

/** Puts actions the server has not confirmed yet on top of the state it sent. */
export const replay = (base: EngineState, pending: readonly Intent[]) => pending.reduce(applyIntent, base);
