import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { initialState, newProfile } from "../../core-engine";
import { cardItem, cheatDayStatus, planDeck, usePlanStore, weekOf } from "../../store/plan";
import { act, useStore } from "../../store/store";
import { sampleProfile } from "../status/status-data";

it("updates before IndexedDB resolves, keeps health read-only, and reloads week-scoped progress", async () => {
  const sunday = new Date(2026, 0, 4, 12);
  const monday = new Date(2026, 0, 5, 12);
  const tuesday = new Date(2026, 0, 6, 12);
  const state = usePlanStore.getState;
  await state().load(sunday);
  const initial = state().plan!;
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
  expect(state().log("   ", monday)).toBe(false);
  expect(state().log(" A short walk ", monday)).toBe(true);
  await state().save();
  usePlanStore.setState({ plan: null });
  await state().load(tuesday);
  expect(state().plan?.logs).toEqual([{ day: "2026-01-05", text: "A short walk" }]);

  const deck = planDeck(state().plan!, initialState(sampleProfile), tuesday);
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

it("gives the item of a Mystery Card once a day, and Rest Days come from the character", async () => {
  const now = new Date(2027, 0, 5, 12), day = "2027-01-05";
  await useStore.getState().setEngine(initialState(newProfile(now.toISOString())));
  const { plan, completeDailyQuest, rerollDailyDeck } = usePlanStore.getState();
  const engine = () => useStore.getState().engine!;
  const card = planDeck(plan!, engine(), now).mysteryCard;
  rerollDailyDeck();
  expect(planDeck(usePlanStore.getState().plan!, engine(), now).mysteryCard).toEqual(card);
  expect(cardItem(card, false, engine(), day)).toBe(card.item);
  const answer = { answerText: "Hôm nay tập trung làm bài vì muốn cải thiện rõ ràng, ngày mai sẽ giữ nhịp đều." };
  expect(await completeDailyQuest(card, answer, now)).toMatchObject({ ok: true, item: card.item });
  expect(engine().profile[card.item!]).toBe(1);
  expect(cardItem(card, true, engine(), day)).toBe(card.item);
  expect(cardItem(card, false, engine(), day)).toBeUndefined(); // For example finished on another device.
  expect(weekOf(engine(), now).restDays).toEqual({ done: 0, target: 2 });
  act({ kind: "rest_day_activate", day }, now);
  expect(weekOf(engine(), now).restDays).toEqual({ done: 1, target: 2 });
});
