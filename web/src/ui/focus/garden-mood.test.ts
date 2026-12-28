import { expect, test } from "vitest";
import { newProfile } from "../../core-engine";
import { gardenMood } from "./garden-mood";

const DAY = 86_400_000, start = Date.UTC(2027, 0, 1);
const profile = (values: Record<string, number> = {}) => {
  const made = newProfile(new Date(start).toISOString());
  for (const [key, value] of Object.entries(values)) Object.assign(made.stats[key as keyof typeof made.stats], { value });
  return made;
};

test("a new character has a plain garden", () => {
  expect(gardenMood(profile(), start)).toEqual({ lanterns: false, lush: false, fog: false });
  expect(gardenMood(undefined, start)).toEqual({ lanterns: false, lush: false, fog: false });
});

test("the garden answers to the mean of a pair of stats", () => {
  expect(gardenMood(profile({ INT: 2.1, PROF: 1.8 }), start).lanterns).toBe(false);
  expect(gardenMood(profile({ INT: 2.1, PROF: 1.9 }), start)).toMatchObject({ lanterns: true, lush: false });
  expect(gardenMood(profile({ STR: 3, END: 1 }), start)).toMatchObject({ lanterns: false, lush: true });
});

test("fog comes after three days with nothing done, and one activity of any kind lifts it", () => {
  const idle = profile();
  expect(gardenMood(idle, start + 3 * DAY - 1).fog).toBe(false);
  expect(gardenMood(idle, start + 3 * DAY).fog).toBe(true);
  idle.stats.CHA.lastActiveAt = new Date(start + 3 * DAY).toISOString();
  expect(gardenMood(idle, start + 3 * DAY).fog).toBe(false);
});
