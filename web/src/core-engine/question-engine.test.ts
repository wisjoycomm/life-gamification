import { expect, test } from "vitest";
import { STAT_KEYS, type StatKey } from "./index";
import {
  evaluateCalibrationQuiz,
  evaluateHybridRubric,
  generateCalibrationQuiz,
  generateRankUpTrial,
  resolveHybridTrial,
  type AssessmentQuestion,
} from "./question-engine";
import { evaluateRubricAnswer, type RubricResult } from "./scoring";

test("generateRankUpTrial produces 2 MCQ + 1 rubric prompt for every primary stat", () => {
  for (const key of STAT_KEYS) {
    const trial = generateRankUpTrial(key, 3, 2);
    expect(trial.statKey).toBe(key);
    expect(trial.source).toBe("offline");
    expect(trial.questions).toHaveLength(3);
    expect(trial.questions.filter((q) => q.kind === "mcq")).toHaveLength(2);
    expect(trial.questions.filter((q) => q.kind === "rubric")).toHaveLength(1);
  }
});

test("the best answer can stand anywhere, and one test always looks the same", () => {
  const tests = [0, 1, 2, 3].flatMap((seed) => [...STAT_KEYS.map((key) => generateRankUpTrial(key, 3, seed)), generateCalibrationQuiz(seed)]);
  const choices = tests.flatMap(({ questions }) => questions).flatMap(({ options }) => (options ? [options] : []));
  const places = choices.map((options) => options.findIndex(({ score }) => score === 1));
  for (const place of [0, 1, 2]) {
    const share = places.filter((at) => at === place).length / places.length;
    expect(share, `place ${place}`).toBeGreaterThan(0.2);
    expect(share, `place ${place}`).toBeLessThan(0.5);
  }
  for (const { questions } of tests) for (const q of questions) expect(q.optionScores).toEqual(q.options?.map(({ score }) => score));
  expect(generateRankUpTrial("INT", 3, 1)).toEqual(generateRankUpTrial("INT", 3, 1));
});

test("generateCalibrationQuiz and evaluateCalibrationQuiz cover all 8 axes and rank bottom 3", () => {
  const quiz = generateCalibrationQuiz(1);
  expect(quiz.questions.map((q) => q.statKey)).toEqual([...STAT_KEYS]);

  const answers = quiz.questions.map((q) => {
    const bestIndex = q.optionScores?.indexOf(Math.max(...(q.optionScores ?? [0]))) ?? 0;
    const worstIndex = q.optionScores?.indexOf(Math.min(...(q.optionScores ?? [1]))) ?? 1;
    const isWeakAxis = q.statKey === "STR" || q.statKey === "CHA" || q.statKey === "SOUL";
    return {
      questionId: q.id,
      kind: "mcq" as const,
      selectedIndex: isWeakAxis ? worstIndex : bestIndex,
    };
  });

  const res = evaluateCalibrationQuiz(quiz, answers);
  expect(res.recommendedFocusAxes.sort()).toEqual(["CHA", "SOUL", "STR"]);
  expect(res.overallPct).toBeGreaterThan(50);
});

const answer = "Hôm nay đã hoàn thành 50 phút Focus vì muốn sửa xong bug, ngày mai sẽ viết tiếp test.";
const written = (statKey: StatKey) => generateRankUpTrial(statKey, 3, 0).questions[2];

test("hybrid trial & rubric gracefully fall back to offline engine when AI is disabled or errors", async () => {
  let called = false;
  const failingProvider = {
    async generateQuestions() {
      called = true;
      throw new Error("Network down");
    },
    async evaluateRubric() {
      called = true;
      throw new Error("Timeout");
    },
  };

  const trialDisabled = await resolveHybridTrial("INT", 3, 0, failingProvider, { enabled: false });
  expect(called).toBe(false);
  expect(trialDisabled.source).toBe("offline");

  const trialFallback = await resolveHybridTrial("INT", 3, 0, failingProvider, { enabled: true });
  expect(called).toBe(true);
  expect(trialFallback.source).toBe("offline");
  expect(trialFallback.questions).toHaveLength(3);

  called = false;
  const rubricFallback = await evaluateHybridRubric(written("INT"), answer, failingProvider, { enabled: true });
  expect(called).toBe(true);
  expect(rubricFallback).toEqual(evaluateRubricAnswer(answer));
});

test("only AI that the player allowed gets an answer, and never one about people, about values or without content", async () => {
  const marks: RubricResult = { ...evaluateRubricAnswer(answer), source: "ai", score: 70 };
  const read: string[] = [];
  const provider = { async evaluateRubric(question: AssessmentQuestion, text: string) { read.push(`${question.statKey} ${text}`); return marks; } };
  for (const statKey of STAT_KEYS) {
    const own = statKey === "CHA" || statKey === "SOUL";
    expect(await evaluateHybridRubric(written(statKey), answer, provider, { enabled: true }), statKey).toEqual(own ? evaluateRubricAnswer(answer) : marks);
    expect((await evaluateHybridRubric(written(statKey), answer, provider, { enabled: false })).source).toBeUndefined();
    expect((await evaluateHybridRubric(written(statKey), "ok ok ok ok ok ok ok", provider, { enabled: true })).score).toBe(15);
  }
  expect(read).toEqual(STAT_KEYS.filter((key) => key !== "CHA" && key !== "SOUL").map((key) => `${key} ${answer}`));
  // Without a choice of the player, AI is off.
  expect((await evaluateHybridRubric(written("INT"), answer, provider)).source).toBeUndefined();
});
