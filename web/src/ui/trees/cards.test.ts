import { expect, test } from "vitest";
import type { MatureTreeRecord, TreeSight } from "../../store/focus";
import { cardLink, cardNumber, cardOf, readCardLink, shotOf, sortCards } from "./cards";
import { describeForest } from "./kinds";

const noon = new Date(2027, 3, 8, 12).getTime(), night = new Date(2027, 9, 8, 23, 20).getTime();
const see = (weather: TreeSight["weather"], biome: TreeSight["place"]["biome"] = "lake", wild = true, at = noon): TreeSight => ({ place: { biome, land: 3 }, weather, at, wild });
// Seed 1 to 3 are plain trees, so only the sky makes their cards rare.
const grown = (sights: (TreeSight | undefined)[], seed = 1): MatureTreeRecord =>
  ({ seed, species: "pine", grownMinutes: 180, targetMinutes: 180, completedAt: noon, sessions: sights.map((sight) => ({ at: noon, minutes: 60, note: "", sight })) });
const card = (sights: (TreeSight | undefined)[]) => cardOf(describeForest([grown(sights)])[0]);

test("a card shows the rarest sight of all sessions of its tree", () => {
  expect(card([see("rain"), see("aurora", "lake", true, night), see("clear")])).toMatchObject({ rarity: "Epic", sight: { weather: "aurora" }, at: night });
  expect(card([see("rain"), see("clear")])).toMatchObject({ rarity: "Common", sight: { weather: "clear" } });
});

test("a weather that the player chose is a picture and never a find", () => {
  expect(card([see("aurora", "lake", false)])).toMatchObject({ rarity: "Common" });
  // It was noon, and the northern lights need a dark sky.
  expect(shotOf(card([see("aurora", "lake", false)])).scenery).toMatchObject({ weather: "aurora", hour: 22.5 });
});

test("a tree from before there were cards gets a plain one", () => {
  const old = card([undefined]);
  expect(old).toMatchObject({ rarity: "Common", at: noon });
  expect(old.sight).toBeUndefined();
  expect(shotOf(old).scenery).toMatchObject({ biome: "hills", land: 0, weather: "clear" });
  expect(cardOf(describeForest([{ ...grown([]), sessions: undefined, completedAt: 0 }])[0]).at).toBe(0);
});

test("cards lie by region, the rarest first, and what is missing stays to be found", () => {
  const { regions, old } = sortCards(describeForest([grown([see("rain")]), grown([see("aurora")]), grown([see("storm", "bay")]), grown([undefined]), grown([see("rainbow", "lake", false)])]));
  const lake = regions.find(({ biome }) => biome === "lake")!;
  expect(lake.cards.map(({ sight }) => sight!.weather)).toEqual(["aurora", "rainbow", "rain"]);
  expect(lake.missing).toContain("rainbow");
  expect(lake.missing).not.toContain("aurora");
  expect(regions.find(({ biome }) => biome === "bay")!.cards).toHaveLength(1);
  expect(old).toHaveLength(1);
});

test("a link holds the whole card and nothing that the player wrote", () => {
  const tree = { ...grown([see("aurora", "lake", true, night)]), id: "3f9a21c7-0000-4000-8000-000000000000", owner: "Nguyễn Ánh ✿" };
  tree.sessions![0].note = "my secret";
  const mine = cardOf(describeForest([tree])[0]), hash = cardLink(mine), read = readCardLink(hash)!;
  expect(hash).toMatch(/^card-[\w-]+$/);
  expect(read).toMatchObject({ rarity: mine.rarity, at: mine.at, sight: mine.sight, tree: { id: tree.id, owner: tree.owner } });
  expect(shotOf(read)).toEqual(shotOf(mine));
  expect(cardNumber(read)).toBe("3F9A-21C7");
  expect(JSON.stringify(read)).not.toContain("secret");
  expect(readCardLink(cardLink(card([undefined])))).toMatchObject({ rarity: "Common", sight: undefined });
});

test("a broken or forged link opens no card", () => {
  const link = (parts: unknown) => `card-${btoa(JSON.stringify(parts))}`;
  for (const hash of ["card-", "card-%%%", link({}), link([2, "a", "b", 1, "oak", null, 1, 180]), link([1, "a", "b", 1, "cactus", null, 1, 180]), link([1, "a", "b", -1, "oak", null, 1, 180]),
    link([1, "a", "b", 1, "oak", null, 1, 180, "moon", 1, "rain", 1, 1]), link([1, "a", "b", 1, "oak", null, 1, 180, "lake", 1, "frogs", 1, 1])]) expect(readCardLink(hash)).toBeNull();
});
