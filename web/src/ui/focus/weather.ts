/** The weather of the garden and what one hears in it. Pure. */
import type { LangText } from "../../core-engine/text";
import { hillPlan, type Place } from "./garden-place";

export const WEATHERS = [
  { id: "clear", label: { en: "Clear", vi: "Nắng" } }, { id: "wind", label: { en: "Windy", vi: "Gió" } }, { id: "mist", label: { en: "Mist", vi: "Sương" } },
  { id: "rain", label: { en: "Rain", vi: "Mưa" } }, { id: "storm", label: { en: "Storm", vi: "Giông" } },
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
export type Air = { gloom: number; rain: number; haze: number };
const AIR: Record<Weather, Air> = {
  clear: { gloom: 0, rain: 0, haze: 0 }, wind: { gloom: 0.1, rain: 0, haze: 0 }, mist: { gloom: 0.42, rain: 0, haze: 1 },
  rain: { gloom: 0.68, rain: 0.6, haze: 0.3 }, storm: { gloom: 1, rain: 1, haze: 0.2 },
};
export const airOf = (weather: Weather = "clear"): Air => ({ ...AIR[weather] });
export const isWindy = (weather?: Weather) => weather === "wind" || weather === "storm";

const SPELL = 2 * 3_600_000;
/** Of a hundred spells of two hours, how many bring which weather. */
const ODDS: readonly (readonly [Weather, number])[] = [["clear", 45], ["wind", 18], ["mist", 10], ["rain", 18], ["storm", 9]];

/** The weather of a place when nobody chooses it. Every place has its own, and it changes every two hours. */
export function weatherAt({ land }: Pick<Place, "land">, now: number): Weather {
  let h = Math.imul(Math.floor(now / SPELL) ^ Math.imul(land + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  let left = ((h ^ (h >>> 16)) >>> 0) % 100;
  for (const [weather, share] of ODDS) if ((left -= share) < 0) return weather;
  return "clear";
}

/** What one hears: the water that is in the picture, and the weather over it. */
export function soundsOf({ biome, land }: Place, weather: Weather): SoundLevels {
  const levels: SoundLevels = { wind: weather === "wind" ? 1 : weather === "storm" ? 0.7 : weather === "mist" ? 0.2 : 0.35 };
  if (biome === "hills" && hillPlan(land).brook) levels.stream = 0.8;
  if (biome === "lake") levels.waves = 0.4;
  if (biome === "beach") levels.waves = 1;
  if (biome === "cliff") levels.falls = 0.8;
  if (weather === "rain") levels.rain = 0.8;
  if (weather === "storm") { levels.rain = 1; levels.thunder = 1; }
  return levels;
}

/** The same with the choice of the player. */
export function mixLevels(scene: SoundLevels, mix: readonly SoundId[] | null): SoundLevels {
  return mix ? Object.fromEntries(mix.map((id) => [id, Math.max(0.8, scene[id] ?? 0)])) : scene;
}
