/** What is on the card of a grown tree. Pure. */
import type { LangText } from "../../core-engine/text";
import { bestSight, sightRank, type TreeSight } from "../../store/focus";
import { CLIMATES, sightRarity, sightsOf } from "../focus/climate";
import { computeMoonPhase, GARDEN_BIOMES, RARITY_LABELS, TREE_SPECIES, type GardenBiome, type MutationRarity, type TreeSpecies } from "../focus/garden-pcg";
import { WEATHERS, type Weather } from "../focus/weather";
import { describeForest, type GrownTree } from "./kinds";
import type { Shot } from "./tree-pictures";

export type CardRarity = MutationRarity | "Common";
export const CARD_RARITIES: readonly CardRarity[] = ["Common", "Rare", "Epic", "Mythic"];
export const CARD_LABELS: Record<CardRarity, LangText> = { Common: { en: "Common", vi: "Thường" }, ...RARITY_LABELS };
/** The colors of the edge from its upper left corner to the lower right one, and of the gems. */
export const FRAMES: Record<CardRarity, { edge: readonly string[]; gem: string }> = {
  Common: { edge: ["#fffdf7", "#e9dfc9", "#fffaf0", "#ddd0b6"], gem: "#fdf6e3" },
  Rare: { edge: ["#e9f7fb", "#8fb9c8", "#f4fbfd", "#7ba9ba"], gem: "#bfeaf8" },
  Epic: { edge: ["#fff0bd", "#d8a441", "#fff6d8", "#c48a2a"], gem: "#ffd978" },
  Mythic: { edge: ["#7df5cf", "#8aa8ff", "#f6b6ff", "#ffe9a8", "#7df5cf", "#8aa8ff"], gem: "#9ff5d9" },
};

export type Card = { tree: GrownTree; sight?: TreeSight; rarity: CardRarity; /** When it was: the sight, or the day on which the tree was grown. 0: nobody knows. */ at: number };
/** The first signs of its ID are enough to tell cards apart. */
export const cardNumber = ({ tree: { id = "" } }: Card) => id.replaceAll("-", "").slice(0, 8).toUpperCase().replace(/(.{4})(?=.)/, "$1-");

/** A card is as rare as the rarest thing on it: what the sky showed, or the form of the tree. */
export function cardOf(tree: GrownTree): Card {
  const sight = bestSight(tree), rank = Math.max(sight ? sightRank(sight) : 0, tree.rare ? CARD_RARITIES.indexOf(tree.rare.rarity) : 0);
  return { tree, sight, rarity: CARD_RARITIES[rank], at: sight?.at ?? tree.completedAt };
}

/** Trees of older versions did not keep where they grew. They stand on a plain hill by day. */
export function shotOf({ tree: { seed, species, variantIndex }, sight }: Card): Shot {
  const time = new Date(sight?.at ?? 0), hour = sight ? time.getHours() + Math.floor(time.getMinutes() / 15) / 4 : 10;
  // The northern lights need their night, also when Premium has chosen them by day.
  const dark = sight && (sight.weather === "aurora" || sight.weather === "meteors") && hour >= 5 && hour < 20;
  return {
    seed, species, variantIndex,
    scenery: { biome: sight?.place.biome ?? "hills", land: sight?.place.land ?? 0, weather: sight?.weather ?? "clear", hour: dark ? 22.5 : hour, moon: sight ? Math.round(computeMoonPhase(time).phase * 20) / 20 : 0.5 },
  };
}

/**
 * A card as the end of a link: everything that draws it, so whoever opens the link sees it move, without an account. What
 * the player wrote about the sessions stays out. Anybody can write such a link, so it shows a card and proves nothing.
 */
const LINK = "card-";
export const isCardLink = (hash: string) => hash.startsWith(LINK);
export function cardLink(card: Card, signature = "") {
  const { tree: { seed, species, variantIndex, id, completedAt, targetMinutes, owner }, sight } = card;
  const parts = [1, id ?? "", owner ?? signature, seed, species, variantIndex ?? null, completedAt, targetMinutes, ...sight ? [sight.place.biome, sight.place.land, sight.weather, sight.at, Number(sight.wild)] : []];
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  return LINK + btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1e14;
/** Null: this is no card. */
export function readCardLink(hash: string): Card | null {
  try {
    const bytes = Uint8Array.from(atob(hash.slice(LINK.length).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const [version, id, owner, seed, species, variantIndex, completedAt, targetMinutes, biome, land, weather, at, wild] = JSON.parse(new TextDecoder().decode(bytes)) as unknown[];
    if (version !== 1 || typeof id !== "string" || id.length > 40 || typeof owner !== "string" || ![seed, completedAt, targetMinutes].every(isWhole)
      || !TREE_SPECIES.some((item) => item.id === species) || variantIndex !== null && !(isWhole(variantIndex) && variantIndex < 1000)) return null;
    const isSight = GARDEN_BIOMES.some((item) => item.id === biome) && isWhole(land) && isWhole(at) && WEATHERS.some((item) => item.id === weather);
    if (biome !== undefined && !isSight) return null;
    const sight = isSight ? { place: { biome, land }, weather, at, wild: wild === 1 } as TreeSight : undefined;
    return cardOf(describeForest([{
      id, owner: owner.slice(0, 40), seed: seed as number, species: species as TreeSpecies, variantIndex: variantIndex as number ?? undefined, grownMinutes: targetMinutes as number, targetMinutes: targetMinutes as number,
      completedAt: completedAt as number, sessions: sight && [{ at: sight.at, minutes: 0, note: "", sight }],
    }])[0]);
  } catch { return null; }
}

const byRarity = (a: Card, b: Card) => CARD_RARITIES.indexOf(b.rarity) - CARD_RARITIES.indexOf(a.rarity) || b.tree.index - a.tree.index;
export type Region = { biome: GardenBiome; cards: Card[]; /** Sights of this region that no card has yet, the most common first. */ missing: Weather[]; sights: number };

/** The cards of each region, the rarest first, and those of older versions without a region. */
export function sortCards(trees: readonly GrownTree[]): { regions: Region[]; old: Card[] } {
  const cards = trees.map(cardOf).sort(byRarity);
  return {
    regions: GARDEN_BIOMES.map(({ id: biome }) => {
      const here = cards.filter(({ sight }) => sight?.place.biome === biome), sights = sightsOf(biome);
      const seen = new Set(here.flatMap(({ sight }) => sight?.wild ? [sight.weather] : []));
      return { biome, cards: here, missing: sights.filter((weather) => !seen.has(weather)), sights: sights.length };
    }),
    old: cards.filter(({ sight }) => !sight),
  };
}

export const regionOf = (biome: GardenBiome) => CLIMATES[biome].region;
export const rarityOfSight = (biome: GardenBiome, weather: Weather): CardRarity => sightRarity(biome, weather) ?? "Common";
