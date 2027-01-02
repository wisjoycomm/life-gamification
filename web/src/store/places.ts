/** Which places a player has, and what another one costs. Pure. */
import { GARDEN_BIOMES, type GardenBiome } from "../ui/focus/garden-pcg";
import { placeWord, viewOf, VIEWS, WIDE_LAND, type Place } from "../ui/focus/garden-place";

export type PlaceData = {
  /** The player's own number. The first place of every kind comes from it, so no two players have the same. 0: not chosen yet. */
  home: number;
  /** Places that were paid for, the oldest first. */
  bought: Place[];
  /** Kinds that stay open although not enough trees have grown: they were in use before kinds had to be opened. */
  kept: GardenBiome[];
  /** Dew that is gone. */
  spent: number;
  /** Where the garden is now. */
  place: Place | null;
};
type Grown = { forest: readonly { targetMinutes: number }[]; activeTree: { grownMinutes: number }; /** Trees that grow on in other places. */ waiting?: readonly { grownMinutes: number }[] };

/** How many grown trees open a kind of place. The kinds of Premium need none. */
export const TREES_TO_OPEN: Record<GardenBiome, number> = { hills: 0, lake: 1, zen: 3, beach: 5, cliff: 8, desert: 12, maples: 16, island: 20, terraces: 0, bay: 0, savanna: 0, canyon: 0 };
/** The kinds in the order in which they open, and those of Premium after them. */
export const PLACE_KINDS = [...GARDEN_BIOMES].sort((a, b) => Number(a.premium ?? false) - Number(b.premium ?? false) || TREES_TO_OPEN[a.id] - TREES_TO_OPEN[b.id]);
export const isPremiumPlace = (biome: GardenBiome) => Boolean(GARDEN_BIOMES.find(({ id }) => id === biome)!.premium);

export const samePlace = (a: Place, b: Place) => a.biome === b.biome && a.land === b.land;
export const isUnlocked = ({ kept, forest }: Pick<PlaceData, "kept"> & Pick<Grown, "forest">, biome: GardenBiome, premium: boolean) =>
  isPremiumPlace(biome) ? premium : forest.length >= TREES_TO_OPEN[biome] || kept.includes(biome);

/** The land of a kind that belongs to the player from the start. Older players have lands that show the first view, see `WIDE_LAND`. */
export const firstPlace = (home: number, biome: GardenBiome): Place =>
  ({ biome, land: home && ((Math.imul(home, 0x9e3779b1) ^ Math.imul(GARDEN_BIOMES.findIndex(({ id }) => id === biome) + 1, 0x85ebca6b)) >>> 1 || 1) + (home >= WIDE_LAND ? WIDE_LAND : 0) });

/** Without Premium its places wait, also those that were paid for. */
export function ownedPlaces(data: Pick<PlaceData, "home" | "bought" | "kept"> & Pick<Grown, "forest">, premium: boolean): Place[] {
  return PLACE_KINDS.filter(({ id }) => isUnlocked(data, id, premium)).flatMap(({ id }) => [firstPlace(data.home, id), ...data.bought.filter(({ biome }) => biome === id)]);
}

export function currentPlace(data: PlaceData & Pick<Grown, "forest">, premium: boolean): Place {
  const owned = ownedPlaces(data, premium);
  return owned.find((own) => data.place && samePlace(own, data.place)) ?? owned[0];
}

/** Every minute that a tree has grown gives one drop of dew. */
export const dewOf = ({ forest, activeTree, waiting = [], spent }: Pick<PlaceData, "spent"> & Grown) =>
  Math.max(0, Math.floor([activeTree, ...waiting].reduce((sum, { grownMinutes }) => sum + grownMinutes, 0) + forest.reduce((sum, { targetMinutes }) => sum + targetMinutes, 0)) - spent);

/** Each place costs more than the one before it, up to a limit. */
export const placePrice = ({ bought }: Pick<PlaceData, "bought">) => Math.min(800, 200 + bought.length * 100);

/** Some land of this kind that the player does not have, seen from a side they do not have yet, with a name that is still free where there is one. */
export function findLand(biome: GardenBiome, owned: readonly Place[], random = Math.random): Place {
  const mine = owned.filter((own) => own.biome === biome), names = new Set(mine.map(({ land }) => placeWord(land))), views = new Set(mine.map(viewOf)), isNew = views.size < VIEWS[biome].length;
  let land = 0;
  for (let i = 0; i < 40; i++) {
    land = WIDE_LAND + Math.floor(random() * 0x7fffffff) + 1;
    if (!names.has(placeWord(land)) && !(isNew && views.has(viewOf({ biome, land })))) break;
  }
  return { biome, land };
}
