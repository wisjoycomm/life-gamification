import { expect, test } from "vitest";
import { sampleProfile } from "../ui/status/status-data";
import {
  calculateActionXp,
  computeDailyScore,
  evaluateQuizAttempt,
  evaluateRubricAnswer,
} from "./scoring";

test("calculateActionXp rewards stronger proofs over self-check and scales by band & quality", () => {
  const selfTick = calculateActionXp({ tier: "standard", proofType: "self_check", statValue: 2.0 });
  const timer = calculateActionXp({ tier: "standard", proofType: "timer_output", statValue: 2.0 });
  const rubric = calculateActionXp({ tier: "standard", proofType: "quiz_rubric", statValue: 2.0 });
  const health = calculateActionXp({ tier: "standard", proofType: "health_sync", statValue: 2.0 });
  const artifact = calculateActionXp({ tier: "standard", proofType: "artifact", statValue: 2.0 });
  const friend = calculateActionXp({ tier: "standard", proofType: "friend_witness", statValue: 2.0 });

  expect(selfTick.micro).toBe(true);
  expect(timer.micro).toBe(false);
  expect(selfTick.rawXp).toBeLessThan(timer.rawXp);
  expect(timer.rawXp).toBeLessThan(rubric.rawXp);
  expect(rubric.rawXp).toBeLessThan(health.rawXp);
  expect(health.rawXp).toBeLessThan(artifact.rawXp);
  expect(artifact.rawXp).toBeLessThan(friend.rawXp);

  const rejected = calculateActionXp({ tier: "deep", proofType: "quiz_rubric", statValue: 2.5, quality: 0.15 });
  expect(rejected.rawXp).toBe(0);

  const highStreak = calculateActionXp({ tier: "deep", proofType: "timer_output", statValue: 5.2, streakDays: 10 });
  expect(highStreak.rawXp).toBeGreaterThan(150);
});

test("evaluateRubricAnswer rejects short/spam entries and passes specific Vietnamese reflection with next step", () => {
  const spam = evaluateRubricAnswer("ok ok ok ok ok");
  expect(spam.passed).toBe(false);
  expect(spam.score).toBeLessThan(30);

  const tiny = evaluateRubricAnswer("xong roi");
  expect(tiny.passed).toBe(false);

  const thoughtful = evaluateRubricAnswer(
    "Hôm nay tập trung đọc 30 trang tài liệu kiến trúc vì muốn giải quyết nút thắt sync; ngày mai sẽ viết test xác minh luôn.",
  );
  expect(thoughtful.passed).toBe(true);
  expect(thoughtful.score).toBe(100);
  expect(thoughtful.criteria).toEqual({ specificity: 40, insight: 30, nextStep: 30 });
});

test("the same answer scores alike in English and Vietnamese", () => {
  const pairs = [
    ["Ran 5 km slower than last week because my legs felt heavy; tomorrow I'll sleep before 23:00.",
      "Chạy 5 km chậm hơn tuần trước vì chân thấy nặng; ngày mai sẽ ngủ trước 23:00."],
    ["Legs were tired, so I walked the last lap. I'll continue on Friday.",
      "Chân mỏi nên mình đi bộ vòng cuối. Thứ Sáu sẽ tiếp tục."],
    ["Read ten pages about sync and wrote a short summary today.",
      "Đọc mười trang về đồng bộ và viết tóm tắt ngắn hôm nay."],
  ];
  for (const [en, vi] of pairs) expect(evaluateRubricAnswer(en).criteria, en).toEqual(evaluateRubricAnswer(vi).criteria);
});

test("evaluateQuizAttempt enforces 75% pass bar across MCQ and rubric questions", () => {
  const questions = [
    { id: "q1", kind: "mcq" as const, optionScores: [1, 0, 0.5] },
    { id: "q2", kind: "rubric" as const },
  ];

  const pass = evaluateQuizAttempt(questions, [
    { questionId: "q1", kind: "mcq", selectedIndex: 0 },
    {
      questionId: "q2",
      kind: "rubric",
      text: "Đã chạy 5km ở nhịp đều vì tuần qua ngủ đủ hơn, tuần này sẽ giữ đều 3 buổi chạy nhẹ.",
    },
  ]);
  expect(pass.passed).toBe(true);
  expect(pass.pct).toBe(100);

  const fail = evaluateQuizAttempt(questions, [
    { questionId: "q1", kind: "mcq", selectedIndex: 1 },
    { questionId: "q2", kind: "rubric", text: "done" },
  ]);
  expect(fail.passed).toBe(false);
  expect(fail.pct).toBeLessThan(75);

  // Marks that AI has given count as they are.
  const marks = { ...evaluateRubricAnswer("done"), source: "ai" as const, score: 90, passed: true };
  const marked = evaluateQuizAttempt(questions, [
    { questionId: "q1", kind: "mcq", selectedIndex: 0 },
    { questionId: "q2", kind: "rubric", text: "done" },
  ], new Map([["q2", marks]]));
  expect(marked).toMatchObject({ pct: 95, passed: true, perQuestion: [{ score: 100 }, { score: 90, passed: true, rubric: { source: "ai" } }] });
});

test("computeDailyScore combines must-do, quota, balance, and vows into S..D grade", () => {
  const s = computeDailyScore({
    mustDoDone: 3,
    mustDoTotal: 3,
    quotaRatio: 1,
    stats: sampleProfile.stats,
    vowsKept: 1,
    vowsTotal: 1,
  });
  expect(s.score).toBeGreaterThanOrEqual(85);
  expect(["S", "A"]).toContain(s.grade);

  const low = computeDailyScore({
    mustDoDone: 0,
    mustDoTotal: 3,
    quotaRatio: 0.1,
    stats: sampleProfile.stats,
    vowsKept: 0,
    vowsTotal: 1,
  });
  expect(low.score).toBeLessThan(35);
  expect(low.grade).toBe("D");
});
