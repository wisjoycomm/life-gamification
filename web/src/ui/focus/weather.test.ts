import { expect, test } from "vitest";
import { mergeFocusData, useFocusStore } from "../../store/focus";
import { hillPlan } from "./garden-place";
import { AIR_PARTS, airOf, isMix, isNightly, mixLevels, soundsOf, weatherAt, WEATHERS } from "./weather";

const HOUR = 3_600_000, start = Date.UTC(2027, 0, 1);

test("the weather of a place stays for an hour, is the same for everyone who looks, and every kind comes", () => {
  expect(weatherAt({ land: 5 }, start)).toBe(weatherAt({ land: 5 }, start + HOUR - 1));
  const count = new Map<string, number>(), spells = 12_000;
  for (let i = 0; i < spells; i++) { const w = weatherAt({ land: 1 + (i % 40) }, start + i * HOUR, i % 24 < 5); count.set(w, (count.get(w) ?? 0) + 1); }
  expect([...count.keys()].sort()).toEqual(WEATHERS.map(({ id }) => id).sort());
  expect(Math.abs(count.get("clear")! / spells - 0.18)).toBeLessThan(0.02);
  expect(Math.abs(count.get("snow")! / spells - 0.13)).toBeLessThan(0.02);
});

test("the northern lights and falling stars come by night, the rainbow and petals by day", () => {
  for (let i = 0; i < 2000; i++) {
    const day = weatherAt({ land: 3 }, start + i * HOUR), night = weatherAt({ land: 3 }, start + i * HOUR, true);
    expect(isNightly(day)).toBe(false);
    expect(["rainbow", "petals"]).not.toContain(night);
  }
});

test("every weather brings a whole set of parts from 0 to 1", () => {
  for (const { id } of WEATHERS) for (const part of AIR_PARTS) { expect(airOf(id)[part]).toBeGreaterThanOrEqual(0); expect(airOf(id)[part]).toBeLessThanOrEqual(1); }
});

test("one hears the water that is in the picture and the weather over it", () => {
  const brook = Array.from({ length: 40 }, (_, i) => i + 1).find((land) => hillPlan(land).brook)!;
  expect(soundsOf({ biome: "hills", land: brook }, "clear").stream).toBeGreaterThan(0);
  expect(soundsOf({ biome: "hills", land: 0 }, "clear").stream).toBeUndefined();
  expect(soundsOf({ biome: "beach", land: 1 }, "clear")).toMatchObject({ waves: 1 });
  expect(soundsOf({ biome: "cliff", land: 1 }, "clear").falls).toBeGreaterThan(0);
  expect(soundsOf({ biome: "zen", land: 1 }, "rain")).not.toHaveProperty("thunder");
  expect(soundsOf({ biome: "zen", land: 1 }, "storm")).toMatchObject({ rain: 1, thunder: 1 });
});

test("the player's own mix takes the place of the garden's", () => {
  const scene = soundsOf({ biome: "beach", land: 1 }, "storm");
  expect(mixLevels(scene, null)).toBe(scene);
  expect(mixLevels(scene, ["waves", "stream"])).toEqual({ waves: 1, stream: 0.8 });
  expect(isMix(["rain", "radio"])).toBe(false);
});

test("a saved garden with no or with unknown weather opens", () => {
  const now = useFocusStore.getState();
  expect(mergeFocusData({}, now)).toMatchObject({ weather: "auto", sound: false, mix: null });
  expect(mergeFocusData({ weather: "lava", sound: "yes", mix: ["radio"] }, now)).toMatchObject({ weather: "auto", sound: false, mix: null });
  expect(mergeFocusData({ weather: "rain", sound: true, mix: ["rain"] }, now)).toMatchObject({ weather: "rain", sound: true, mix: ["rain"] });
});
