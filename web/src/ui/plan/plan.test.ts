import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { generateDailyDeck } from "../../core-engine/quest-generator";
import { cheatDayStatus, usePlanStore, weeklyQuota } from "../../store/plan";
import { sampleProfile } from "../status/status-data";

it("updates before IndexedDB resolves, keeps health read-only, and reloads week-scoped progress", async () => {
  const sunday = new Date(2026, 0, 4, 12);
  const monday = new Date(2026, 0, 5, 12);
  const tuesday = new Date(2026, 0, 6, 12);
  const state = usePlanStore.getState;
  await state().load(sunday);
  const initial = state().plan!;
  // A new plan starts empty: no sample progress.
  expect(Object.values(weeklyQuota(initial, sunday)).map(({ done }) => done)).toEqual([0, 0, 0, 0]);
  state().logFocus(50, sunday);
  state().logFocus(25, sunday);
  expect(weeklyQuota(state().plan!, sunday).focusMinutes).toEqual({ done: 75, target: 480 });
  expect(weeklyQuota(state().plan!, monday).focusMinutes.done).toBe(0);
  state().setTempo("sprint");
  expect(state().plan?.tempo).toBe("sprint");
  state().useCheatDay(sunday);
  expect(cheatDayStatus(state().plan!, sunday)).toBe("active");
  expect(cheatDayStatus(state().plan!, monday)).toBe("available");
  state().useCheatDay(monday);
  state().useCheatDay(tuesday);
  expect(cheatDayStatus(state().plan!, tuesday)).toBe("used");
  state().reschedule(sunday);
  state().complete("friend", sunday);
  expect(state().plan?.quests.friend.doneOn).toBeUndefined();
  state().complete("friend", monday);
  state().complete("friend", tuesday);
  state().complete("run", monday);
  expect(state().plan?.quests.friend.doneOn).toBe("2026-01-05");
  expect(state().plan?.quests.run).toEqual(initial.quests.run);
  expect(weeklyQuota(state().plan!, monday).friendTouchpoints.done).toBe(1);
  expect(state().log("   ", monday)).toBe(false);
  expect(state().log(" A short walk ", monday)).toBe(true);
  await state().save();
  usePlanStore.setState({ plan: null });
  await state().load(tuesday);
  expect(state().plan?.tempo).toBe("sprint");
  expect(state().plan?.logs).toEqual([{ day: "2026-01-05", text: "A short walk" }]);

  const quota = weeklyQuota(state().plan!, tuesday);
  const deck = generateDailyDeck({
    profile: sampleProfile,
    dayKey: "2026-01-06",
    tempo: "normal",
    quotas: {
      physicalSessions: quota.physicalSessions,
      focusMinutes: quota.focusMinutes,
      friendTouchpoints: quota.friendTouchpoints,
    },
  });
  const rubricQuest = deck.allQuests.find((q) => Boolean(q.promptQuestion)) ?? deck.allQuests[0];
  if (rubricQuest.promptQuestion) {
    const failed = await state().completeDailyQuest(rubricQuest, { proofType: "quiz_rubric", answerText: "ngắn" }, tuesday);
    expect(failed.ok).toBe(false);
  }
  const ok = await state().completeDailyQuest(
    rubricQuest,
    {
      proofType: rubricQuest.promptQuestion ? "quiz_rubric" : "timer_output",
      answerText: "Hôm nay tập trung làm bài vì muốn cải thiện rõ ràng, ngày mai sẽ giữ nhịp đều.",
    },
    tuesday,
  );
  expect(ok.ok).toBe(true);
  expect(ok.xpAwarded).toBeGreaterThan(0);

  state().revealMysteryCard(tuesday);
  expect(state().plan?.mysteryRevealedDay).toBe("2026-01-06");
  const prevNonce = state().plan?.rerollNonce ?? 0;
  state().rerollDailyDeck();
  expect(state().plan?.rerollNonce).toBe(prevNonce + 1);
});
