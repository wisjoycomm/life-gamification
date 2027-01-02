import { expect, test } from "vitest";
import { mergeFocusData, useFocusStore } from "../../store/focus";
import { hillPlan, viewOf } from "./garden-place";
import { AIR_PARTS, airOf, isMix, mixLevels, soundsOf, WEATHERS } from "./weather";

test("every weather brings a whole set of parts from 0 to 1", () => {
  for (const { id } of WEATHERS) for (const part of AIR_PARTS) { expect(airOf(id)[part]).toBeGreaterThanOrEqual(0); expect(airOf(id)[part]).toBeLessThanOrEqual(1); }
});

test("one hears the water that is in the picture and the weather over it", () => {
  const brook = Array.from({ length: 40 }, (_, i) => i + 1).find((land) => hillPlan(land).brook)!;
  expect(soundsOf({ biome: "hills", land: brook }, "clear").stream).toBeGreaterThan(0);
  expect(soundsOf({ biome: "hills", land: 0 }, "clear").stream).toBeUndefined();
  expect(soundsOf({ biome: "beach", land: 1 }, "clear")).toMatchObject({ waves: 1 });
  expect(soundsOf({ biome: "cliff", land: 1 }, "clear").falls).toBeGreaterThan(0);
  const oasis = Array.from({ length: 40 }, (_, i) => i + 1).find((land) => viewOf({ biome: "desert", land }).id === "oasis")!;
  expect(soundsOf({ biome: "desert", land: oasis }, "heat").stream).toBeGreaterThan(0);
  expect(soundsOf({ biome: "desert", land: 0 }, "sandstorm")).toEqual({ wind: 1 });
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
