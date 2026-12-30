import { GARDEN_BIOMES, type GardenBiome } from "./garden-pcg";

const KEY = "lifeos-garden-biome";

/** The scene that the player had chosen on this device before places had their own land. New choices are in the Focus store. */
export function savedBiome(): GardenBiome {
  try {
    const saved = window.localStorage.getItem(KEY);
    return GARDEN_BIOMES.find(({ id }) => id === saved)?.id ?? "hills";
  } catch {
    return "hills";
  }
}
