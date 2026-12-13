import { expect, test } from "vitest";
import { STAT_KEYS } from "./index";
import {
  evaluateCalibrationQuiz,
  evaluateHybridRubric,
  generateCalibrationQuiz,
  generateRankUpTrial,
  resolveHybridTrial,
} from "./question-engine";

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

  const trialDisabled = await resolveHybridTrial("INT", 3, 0, failingProvider, {
    enabled: false,
    endpoint: "",
    model: "",
  });
  expect(called).toBe(false);
  expect(trialDisabled.source).toBe("offline");

  const trialFallback = await resolveHybridTrial("INT", 3, 0, failingProvider, {
    enabled: true,
    endpoint: "https://example.invalid",
    model: "test",
  });
  expect(called).toBe(true);
  expect(trialFallback.source).toBe("offline");
  expect(trialFallback.questions).toHaveLength(3);

  const rubricFallback = await evaluateHybridRubric(
    "prompt",
    "Hôm nay đã hoàn thành 50 phút Focus vì muốn sửa xong bug, ngày mai sẽ viết tiếp test.",
    failingProvider,
    { enabled: true, endpoint: "https://example.invalid", model: "test" },
  );
  expect(rubricFallback.passed).toBe(true);
});
