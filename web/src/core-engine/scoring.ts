import { STAT_KEYS, type StatKey } from "./index";
import type { Lang, LangText } from "./text";

export type QuestTier = "micro" | "standard" | "deep" | "milestone";

export const BASE_XP_BY_TIER: Record<QuestTier, number> = {
  micro: 30,
  standard: 90,
  deep: 150,
  milestone: 240,
};

export type ProofType =
  | "self_check"
  | "timer_output"
  | "quiz_rubric"
  | "health_sync"
  | "artifact"
  | "friend_witness";

export const PROOF_MULTIPLIER: Record<ProofType, number> = {
  self_check: 0.65,
  timer_output: 1.0,
  quiz_rubric: 1.05,
  health_sync: 1.15,
  artifact: 1.2,
  friend_witness: 1.25,
};

/** Lowest passing scores out of 100: a written answer, and a Rank-Up trial. */
export const ANSWER_PASS = 60;
export const TRIAL_PASS = 75;

export function statBandMultiplier(statValue: number): number {
  if (statValue < 2) return 1.0;
  if (statValue < 3) return 1.05;
  if (statValue < 5) return 1.1;
  return 1.15;
}

export interface ActionXpInput {
  tier: QuestTier;
  proofType: ProofType;
  statValue: number;
  quality?: number;
  streakDays?: number;
}

export interface ActionXpResult {
  rawXp: number;
  effectiveMultiplier: number;
  micro: boolean;
  breakdown: {
    baseXp: number;
    proofMultiplier: number;
    bandMultiplier: number;
    streakFactor: number;
    qualityFactor: number;
  };
}

/** Calculates balanced Stat-XP weighted by tier, proof strength, stat band, streak, and rubric quality. */
export function calculateActionXp(input: ActionXpInput): ActionXpResult {
  const baseXp = BASE_XP_BY_TIER[input.tier];
  const proofMultiplier = PROOF_MULTIPLIER[input.proofType];
  const bandMultiplier = statBandMultiplier(input.statValue);
  const streakFactor = 1 + Math.min(0.2, Math.max(0, input.streakDays ?? 0) * 0.02);
  const q = input.quality ?? 1;
  const qualityFactor = q < 0.5 ? 0 : 0.6 + 0.4 * Math.min(1, q);

  const effectiveMultiplier = Number(
    (proofMultiplier * bandMultiplier * streakFactor * qualityFactor).toFixed(4),
  );
  // Whole numbers only, so a half rounds up here and in Go alike (questXP in server/internal/engine/rewards.go).
  const percent = (factor: number) => Math.round(factor * 100);
  const rawXp = q < 0.5 ? 0 : Math.round(
    (baseXp * percent(proofMultiplier) * percent(bandMultiplier) * percent(streakFactor) * (600 + 4 * percent(Math.min(1, q)))) / 1e9,
  );

  return {
    rawXp,
    effectiveMultiplier,
    micro: input.tier === "micro" || input.proofType === "self_check",
    breakdown: {
      baseXp,
      proofMultiplier,
      bandMultiplier,
      streakFactor,
      qualityFactor,
    },
  };
}

export interface RubricCriteriaScore {
  specificity: number;
  insight: number;
  nextStep: number;
}

export interface RubricResult {
  /** Set when AI gave the marks. */
  source?: "ai";
  score: number;
  passed: boolean;
  quality: number;
  criteria: RubricCriteriaScore;
  feedback: LangText;
}

// Both lists are checked whatever the language on screen, and hold the same words in both, so an answer scores alike.
const INSIGHT_CUES = [
  "vì",
  "nên",
  "nhờ",
  "khi",
  "cảm thấy",
  "nhận ra",
  "học được",
  "khó",
  "tốt hơn",
  "lý do",
  "because",
  "learned",
  "realized",
  "felt",
  "feel",
  "noticed",
  "since",
  " so ",
  "thanks to",
  "when",
  "hard",
  "difficult",
  "better",
  "reason",
];

const NEXT_STEP_CUES = [
  "sẽ",
  "ngày mai",
  "tuần này",
  "lần sau",
  "thử",
  "duy trì",
  "bắt đầu",
  "tiếp tục",
  "giữ",
  "hẹn",
  "will",
  "tomorrow",
  "next",
  "plan",
  "keep",
  "start",
  "try",
  "'ll ",
  "\u2019ll ",
  "going to",
  "this week",
  "continue",
  "begin",
  "schedule",
];

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** False for an answer that is too short, or that repeats the same words. */
export function isRealAnswer(text: string): boolean {
  const words = wordsOf(text);
  return text.trim().length >= 15 && words.length >= 4 && new Set(words).size / words.length >= 0.45;
}

/** Evaluates open-ended reflection/proof notes with anti-spam guards and 3 rubric criteria. */
export function evaluateRubricAnswer(text: string): RubricResult {
  const trimmed = text.trim();
  const uniqueWords = new Set(wordsOf(trimmed));

  if (!isRealAnswer(text)) {
    return {
      score: 15,
      passed: false,
      quality: 0.15,
      criteria: { specificity: 10, insight: 5, nextStep: 0 },
      feedback: {
        en: "Too short, or it repeats the same words. Write at least 1–2 concrete sentences (4 or more different words).",
        vi: "Câu trả lời quá ngắn hoặc lặp từ. Hãy viết tối thiểu 1–2 câu cụ thể (từ 4 từ khác nhau trở lên).",
      },
    };
  }

  const lower = trimmed.toLowerCase();
  const hasInsightCue = INSIGHT_CUES.some((cue) => lower.includes(cue));
  const hasNextCue = NEXT_STEP_CUES.some((cue) => lower.includes(cue));

  const specificity = trimmed.length >= 25 && uniqueWords.size >= 6 ? 40 : uniqueWords.size >= 4 ? 22 : 10;
  const insight = hasInsightCue || uniqueWords.size >= 14 ? 30 : trimmed.length >= 28 ? 15 : 8;
  const nextStep = hasNextCue || uniqueWords.size >= 20 ? 30 : uniqueWords.size >= 10 ? 12 : 0;

  const score = Math.min(100, specificity + insight + nextStep);
  const passed = score >= ANSWER_PASS;
  const missing: LangText[] = [];
  if (specificity < 40) missing.push({ en: "give more concrete details", vi: "nêu chi tiết cụ thể hơn" });
  if (insight < 30) missing.push({ en: "add a reason or what you noticed", vi: "thêm nguyên nhân / điều nhận ra" });
  if (nextStep < 30) missing.push({ en: "name the next step (for example: tomorrow I will...)", vi: "chốt bước tiếp theo (ví dụ: ngày mai sẽ...)" });
  const list = (lang: Lang, glue: string) => missing.map((item) => item[lang]).join(glue);

  const feedback: LangText = !passed
    ? {
      en: `Not enough yet (${score}/100). Please ${list("en", " and ")}.`,
      vi: `Chưa đạt (${score}/100). Hãy ${list("vi", " và ")}.`,
    }
    : missing.length === 0
      ? {
        en: "Very clear, with real reflection and a next step.",
        vi: "Rất rõ ràng, phản tư sâu và có bước hành động tiếp theo.",
      }
      : {
        en: `Passed (${score}/100). For the full reward you could ${list("en", ", ")}.`,
        vi: `Đạt yêu cầu (${score}/100). Có thể ${list("vi", ", ")} để nhận thưởng tối đa.`,
      };

  return {
    score,
    passed,
    quality: Number((score / 100).toFixed(2)),
    criteria: { specificity, insight, nextStep },
    feedback,
  };
}

export interface QuizQuestionSpec {
  id: string;
  kind: "mcq" | "rubric";
  optionScores?: readonly number[];
}

export type AssessmentAnswer =
  | { questionId: string; kind: "mcq"; selectedIndex: number }
  | { questionId: string; kind: "rubric"; text: string };

export interface QuizQuestionEvaluation {
  questionId: string;
  score: number;
  maxScore: number;
  passed: boolean;
  feedback: LangText;
  rubric?: RubricResult;
}

export interface QuizAttemptResult {
  totalScore: number;
  maxScore: number;
  pct: number;
  passed: boolean;
  quality: number;
  perQuestion: QuizQuestionEvaluation[];
}

/**
 * Scores mixed MCQ + Rubric trial attempts against a 75% breakthrough passing bar. `marks` holds, by question ID, the
 * written answers that have been marked already.
 */
export function evaluateQuizAttempt(
  questions: readonly QuizQuestionSpec[],
  answers: readonly AssessmentAnswer[],
  marks?: ReadonlyMap<string, RubricResult>,
): QuizAttemptResult {
  const answerMap = new Map(answers.map((a) => [a.questionId, a]));
  let totalScore = 0;
  const maxScore = questions.length * 100;
  const perQuestion: QuizQuestionEvaluation[] = [];

  for (const q of questions) {
    const ans = answerMap.get(q.id);
    if (q.kind === "mcq") {
      const idx = ans?.kind === "mcq" ? ans.selectedIndex : -1;
      const ratio = q.optionScores && idx >= 0 && idx < q.optionScores.length ? Math.max(0, Math.min(1, q.optionScores[idx])) : 0;
      const score = Math.round(ratio * 100);
      totalScore += score;
      perQuestion.push({
        questionId: q.id,
        score,
        maxScore: 100,
        passed: score >= 75,
        feedback: score >= 95 ? { en: "Best choice.", vi: "Lựa chọn tối ưu." }
          : score >= 50 ? { en: "On the right track, but not the best choice.", vi: "Đúng hướng nhưng chưa tối ưu." }
          : { en: "This does not serve the training goal.", vi: "Chưa phù hợp mục tiêu rèn luyện." },
      });
    } else {
      const text = ans?.kind === "rubric" ? ans.text : "";
      const rubric = marks?.get(q.id) ?? evaluateRubricAnswer(text);
      totalScore += rubric.score;
      perQuestion.push({
        questionId: q.id,
        score: rubric.score,
        maxScore: 100,
        passed: rubric.passed,
        feedback: rubric.feedback,
        rubric,
      });
    }
  }

  const pct = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  return {
    totalScore,
    maxScore,
    pct,
    passed: pct >= TRIAL_PASS,
    quality: Number((pct / 100).toFixed(2)),
    perQuestion,
  };
}

export type DailyScoreGrade = "S" | "A" | "B" | "C" | "D";

export interface DailyScoreInput {
  mustDoDone: number;
  mustDoTotal: number;
  quotaRatio: number;
  stats: Record<StatKey, { value: number }>;
  vowsKept: number;
  vowsTotal: number;
}

export interface DailyScoreResult {
  score: number;
  grade: DailyScoreGrade;
  breakdown: {
    mustDo: number;
    quota: number;
    balance: number;
    vow: number;
  };
}

/** Computes Daily Readiness & Execution Score (0..100) and S/A/B/C/D grade. */
export function computeDailyScore(input: DailyScoreInput): DailyScoreResult {
  const mustDoRatio = input.mustDoTotal > 0 ? Math.min(1, Math.max(0, input.mustDoDone / input.mustDoTotal)) : 1;
  const quotaRatio = Math.min(1, Math.max(0, input.quotaRatio));
  const vowsRatio = input.vowsTotal > 0 ? Math.min(1, Math.max(0, input.vowsKept / input.vowsTotal)) : 1;

  const vals = STAT_KEYS.map((k) => input.stats[k]?.value ?? 1);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / vals.length;
  const stdDev = Math.sqrt(variance);
  const balanceRatio = Math.max(0, Math.min(1, 1 - stdDev / 2.2));

  const mustDo = Math.round(mustDoRatio * 40);
  const quota = Math.round(quotaRatio * 30);
  const balance = Math.round(balanceRatio * 20);
  const vow = Math.round(vowsRatio * 10);
  const score = Math.max(0, Math.min(100, mustDo + quota + balance + vow));

  const grade: DailyScoreGrade =
    score >= 90 ? "S" : score >= 78 ? "A" : score >= 65 ? "B" : score >= 50 ? "C" : "D";

  return {
    score,
    grade,
    breakdown: { mustDo, quota, balance, vow },
  };
}
