import { GARDEN_BIOMES, type GardenBiome } from "./garden-pcg";

const KEY = "lifeos-garden-biome";

/** The scene that the player chose for the garden on this device. */
export function savedBiome(): GardenBiome {
  try {
    const saved = window.localStorage.getItem(KEY);
    return GARDEN_BIOMES.find(({ id }) => id === saved)?.id ?? "hills";
  } catch {
    return "hills";
  }
}

export function saveBiome(biome: GardenBiome) {
  try {
    window.localStorage.setItem(KEY, biome);
  } catch {}
}
