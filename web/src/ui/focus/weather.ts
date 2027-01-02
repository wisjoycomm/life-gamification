/** The weather of the garden and what one hears in it. Pure. */
import type { LangText } from "../../core-engine/text";
import { desertView, hillPlan, type Place } from "./garden-place";

export const WEATHERS = [
  { id: "clear", label: { en: "Clear", vi: "Trời quang" } }, { id: "cloud", label: { en: "Clouds", vi: "Mây" } }, { id: "wind", label: { en: "Windy", vi: "Gió" } },
  { id: "mist", label: { en: "Mist", vi: "Sương" } }, { id: "drizzle", label: { en: "Drizzle", vi: "Mưa phùn" } }, { id: "rain", label: { en: "Rain", vi: "Mưa" } },
  { id: "rainbow", label: { en: "Rainbow", vi: "Cầu vồng" } }, { id: "storm", label: { en: "Storm", vi: "Giông" } }, { id: "hail", label: { en: "Hail", vi: "Mưa đá" } },
  { id: "snow", label: { en: "Snow", vi: "Tuyết" } }, { id: "blizzard", label: { en: "Blizzard", vi: "Bão tuyết" } }, { id: "petals", label: { en: "Petals", vi: "Mưa hoa" } },
  { id: "aurora", label: { en: "Aurora", vi: "Cực quang" } }, { id: "meteors", label: { en: "Meteors", vi: "Sao băng" } },
  { id: "dust", label: { en: "Dust", vi: "Bụi cát" } }, { id: "heat", label: { en: "Heat", vi: "Nắng gắt" } }, { id: "sandstorm", label: { en: "Sandstorm", vi: "Bão cát" } },
] as const satisfies readonly { id: string; label: LangText }[];
export type Weather = (typeof WEATHERS)[number]["id"];
export type WeatherChoice = Weather | "auto";

export const SOUNDS = [
  { id: "rain", label: { en: "Rain", vi: "Mưa" } }, { id: "stream", label: { en: "Brook", vi: "Suối" } }, { id: "falls", label: { en: "Falls", vi: "Thác" } },
  { id: "waves", label: { en: "Waves", vi: "Sóng" } }, { id: "wind", label: { en: "Wind", vi: "Gió" } }, { id: "thunder", label: { en: "Thunder", vi: "Sấm" } },
] as const satisfies readonly { id: string; label: LangText }[];
export type SoundId = (typeof SOUNDS)[number]["id"];
/** How loud each sound is, up to 1. A sound that is not in it is silent. */
export type SoundLevels = Partial<Record<SoundId, number>>;

export const isWeatherChoice = (v: unknown): v is WeatherChoice => v === "auto" || WEATHERS.some(({ id }) => id === v);
/** Some sounds the player picked. Null: the garden decides. */
export const isMix = (v: unknown): v is SoundId[] | null => v === null || Array.isArray(v) && v.every((item) => SOUNDS.some(({ id }) => id === item));

/** What a weather brings, each from 0 to 1. */
export const AIR_PARTS = ["gloom", "haze", "rain", "hail", "snow", "petals", "bow", "aurora", "meteors", "sand", "heat"] as const;
export type Air = Record<(typeof AIR_PARTS)[number], number>;
const AIR: Record<Weather, Partial<Air>> = {
  clear: {}, cloud: { gloom: 0.5 }, wind: { gloom: 0.1 }, mist: { gloom: 0.42, haze: 1 },
  drizzle: { gloom: 0.52, rain: 0.26, haze: 0.6 }, rain: { gloom: 0.68, rain: 0.6, haze: 0.3 }, rainbow: { gloom: 0.16, rain: 0.34, bow: 1 },
  storm: { gloom: 1, rain: 1, haze: 0.2 }, hail: { gloom: 0.85, rain: 0.25, hail: 1 },
  snow: { gloom: 0.4, snow: 0.7, haze: 0.3 }, blizzard: { gloom: 0.66, snow: 1, haze: 0.95 },
  petals: { petals: 1 }, aurora: { aurora: 1 }, meteors: { meteors: 1 },
  dust: { gloom: 0.16, sand: 0.45 }, heat: { heat: 1 }, sandstorm: { gloom: 0.5, sand: 1 },
};
export const airOf = (weather: Weather = "clear"): Air => ({ gloom: 0, haze: 0, rain: 0, hail: 0, snow: 0, petals: 0, bow: 0, aurora: 0, meteors: 0, sand: 0, heat: 0, ...AIR[weather] });
export const isWindy = (weather?: Weather) => weather === "wind" || weather === "storm" || weather === "blizzard" || weather === "sandstorm";
/** Nothing falls that keeps butterflies and fireflies at home. */
export const isDry = ({ rain, hail, snow, sand }: Air) => rain < 0.2 && hail < 0.1 && snow < 0.2 && sand < 0.6;
/** These need the stars. */
export const isNightly = (weather: Weather) => weather === "aurora" || weather === "meteors";

/** How white the ground gets in the end. Hail melts soon. */
export const coverOf = (weather?: Weather) => weather === "snow" ? 0.95 : weather === "blizzard" ? 1 : weather === "hail" ? 0.25 : 0;

const WIND: Partial<Record<Weather, number>> = { wind: 1, blizzard: 1, storm: 0.7, mist: 0.2, snow: 0.2, aurora: 0.25, meteors: 0.2, dust: 0.7, heat: 0.15, sandstorm: 1 };
const RAIN: Partial<Record<Weather, number>> = { drizzle: 0.4, rainbow: 0.5, rain: 0.8, hail: 0.9, storm: 1 };
/** What one hears: the water that is in the picture, and the weather over it. */
export function soundsOf({ biome, land }: Place, weather: Weather): SoundLevels {
  const levels: SoundLevels = { wind: WIND[weather] ?? 0.35 }, rain = RAIN[weather];
  if (biome === "hills" && hillPlan(land).brook) levels.stream = 0.8;
  if (biome === "terraces") levels.stream = 0.5;
  if (biome === "lake" || biome === "bay") levels.waves = 0.4;
  if (biome === "beach") levels.waves = 1;
  if (biome === "cliff") levels.falls = 0.8;
  if (biome === "desert" && desertView(land) === "oasis") levels.stream = 0.3;
  if (rain) levels.rain = rain;
  if (weather === "storm") levels.thunder = 1;
  return levels;
}

/** The same with the choice of the player. */
export function mixLevels(scene: SoundLevels, mix: readonly SoundId[] | null): SoundLevels {
  return mix ? Object.fromEntries(mix.map((id) => [id, Math.max(0.8, scene[id] ?? 0)])) : scene;
}
