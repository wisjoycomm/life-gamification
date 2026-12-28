import type { Profile, StatKey } from "../../core-engine";

/** What the garden shows of the character, with no word and no number. */
export type GardenMood = {
  /** Lantern fireflies: the mind has grown. */
  lanterns: boolean;
  /** A thicker meadow: the body has grown. */
  lush: boolean;
  /** A light fog: nothing was done for some days. The next activity lifts it. */
  fog: boolean;
};

/** The mean value of a pair of stats that the garden answers to. */
export const MOOD_VALUE = 2;
export const FOG_AFTER_DAYS = 3;

export function gardenMood(profile: Pick<Profile, "stats"> | undefined, now: number): GardenMood {
  if (!profile) return { lanterns: false, lush: false, fog: false };
  const { stats } = profile;
  // In tenths, so that two values with decimals add up exactly.
  const reached = (a: StatKey, b: StatKey) => Math.round((stats[a].value + stats[b].value) * 10) >= MOOD_VALUE * 20;
  const lastActive = Math.max(...Object.values(stats).map((stat) => Date.parse(stat.lastActiveAt)));
  return { lanterns: reached("INT", "PROF"), lush: reached("STR", "END"), fog: now - lastActive >= FOG_AFTER_DAYS * 86_400_000 };
}
