import { expect, test } from "vitest";
import { sampleProfile } from "../ui/status/status-data";
import { STAT_KEYS, type Profile } from "./index";
import { generateDailyDeck, rankStatPriorities } from "./quest-generator";

function cloneProfile(): Profile {
  return structuredClone(sampleProfile);
}

const zeroQuotas = {
  physicalSessions: { done: 0, target: 3 },
  focusMinutes: { done: 0, target: 480 },
  friendTouchpoints: { done: 0, target: 3 },
};

test("rankStatPriorities surfaces lowest and rusty stats at the top and honors tempo bias", () => {
  const p = cloneProfile();
  p.stats.DEX.value = 1.2;
  p.stats.CHA.rustState = "rusty";

  const normalOrder = rankStatPriorities(p, "normal", zeroQuotas);
  const topTwo = normalOrder.slice(0, 2).map((item) => item.statKey);
  expect(topTwo).toContain("CHA");
  expect(topTwo).toContain("DEX");

  const balanced = cloneProfile();
  for (const k of STAT_KEYS) {
    balanced.stats[k].value = 2.5;
    balanced.stats[k].rustState = "active";
    balanced.stats[k].rankLocked = false;
  }
  const recoveryOrder = rankStatPriorities(balanced, "recovery", zeroQuotas);
  const recoveryTop3 = recoveryOrder.slice(0, 3).map((item) => item.statKey);
  expect(recoveryTop3).toEqual(expect.arrayContaining(["END", "SOUL"]));
});

test("generateDailyDeck builds deterministic 8-axis quests + 1 mystery card and varies by salt", () => {
  const p = cloneProfile();
  const deckA = generateDailyDeck({
    profile: p,
    dayKey: "2026-12-12",
    tempo: "normal",
    quotas: zeroQuotas,
    activeSkills: ["Unity/C#"],
    soulGoals: ["Hoàn thành game indie đầu tiên"],
    coolingContacts: 2,
  });

  const deckASame = generateDailyDeck({
    profile: p,
    dayKey: "2026-12-12",
    tempo: "normal",
    quotas: zeroQuotas,
    activeSkills: ["Unity/C#"],
    soulGoals: ["Hoàn thành game indie đầu tiên"],
    coolingContacts: 2,
  });

  expect(deckA.allQuests.map((q) => q.statKey).sort()).toEqual([...STAT_KEYS].sort());
  expect(deckA.mustDo).toHaveLength(3);
  expect(deckA.mysteryCard.slot).toBe("mystery");
  expect(deckA.allQuests).toEqual(deckASame.allQuests);

  const profQuest = deckA.allQuests.find((q) => q.statKey === "PROF");
  const soulQuest = deckA.allQuests.find((q) => q.statKey === "SOUL");
  const chaQuest = deckA.allQuests.find((q) => q.statKey === "CHA");
  expect(profQuest?.subtitle.en).toContain("Suggested skill: Unity/C# · ");
  expect(soulQuest?.subtitle.vi).toContain("Mục tiêu: Hoàn thành game indie đầu tiên · ");
  expect(chaQuest?.subtitle.en).toContain("2 contacts");
  expect(chaQuest?.subtitle.vi).toContain("2 liên hệ");

  const deckB = generateDailyDeck({
    profile: p,
    dayKey: "2026-12-12",
    tempo: "normal",
    quotas: zeroQuotas,
    salt: 1,
  });
  expect(deckB.allQuests.some((q, idx) => q.id !== deckA.allQuests[idx].id)).toBe(true);
});
