import { expect, test } from "vitest";
import {
  BUCKET_STARTER_PACK,
  draftPrinciplesFromValues,
  evaluateSoulCheckIn,
  formatWoopPlan,
  VALUE_CARDS,
  WOOP_TEMPLATES,
} from "./soul-guide";

test("VALUE_CARDS and draftPrinciplesFromValues provide ACT value coverage and 3..5 principles", () => {
  expect(VALUE_CARDS.length).toBeGreaterThanOrEqual(10);
  const ids = VALUE_CARDS.map((v) => v.id);
  expect(new Set(ids).size).toBe(ids.length);

  const drafts = draftPrinciplesFromValues(["autonomy", "mastery", "vitality", "benevolence", "integrity", "courage"]);
  expect(drafts).toHaveLength(5);
  expect(drafts.every((d) => d.length > 15)).toBe(true);
});

test("WOOP_TEMPLATES and BUCKET_STARTER_PACK include actionable obstacles and Fogg tiny steps", () => {
  expect(WOOP_TEMPLATES.length).toBeGreaterThanOrEqual(4);
  for (const tpl of WOOP_TEMPLATES) {
    expect(formatWoopPlan(tpl)).toContain(tpl.obstacle);
    expect(formatWoopPlan(tpl)).toContain(tpl.ifThenPlan);
  }
  expect(BUCKET_STARTER_PACK.length).toBeGreaterThanOrEqual(10);
  for (const item of BUCKET_STARTER_PACK) {
    expect(item.firstStep.length).toBeGreaterThan(10);
  }
});

test("evaluateSoulCheckIn prevents spam check-ins and rewards thoughtful SDT reflections", () => {
  const spam = evaluateSoulCheckIn({
    autonomy: 5,
    vitality: 5,
    progressStep: 5,
    reflection: "tốt lắm",
    statValue: 2.0,
  });
  expect(spam.passed).toBe(false);
  expect(spam.xpAwarded).toBe(0);

  const valid = evaluateSoulCheckIn({
    autonomy: 4,
    vitality: 4,
    progressStep: 5,
    reflection: "Tuần này mình chọn làm xong module cốt lõi vì muốn giữ cam kết tự chủ; tuần tới sẽ giữ nhịp ngủ sớm.",
    statValue: 2.0,
  });
  expect(valid.passed).toBe(true);
  expect(valid.xpAwarded).toBeGreaterThan(0);
  expect(valid.alignmentPct).toBeGreaterThanOrEqual(75);
});
