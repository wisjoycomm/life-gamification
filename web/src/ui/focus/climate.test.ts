import { expect, test } from "vitest";
import { CLIMATES, huntAt, luckOf, MOST_LUCK, sightRarity, sightsOf, sunHeight, weatherAt, yearlyOf } from "./climate";
import { GARDEN_BIOMES, type GardenBiome } from "./garden-pcg";

const HOUR = 3_600_000, DAY = 24 * HOUR, biomes = GARDEN_BIOMES.map(({ id }) => id);
const at = (month: number, day: number, hour: number, minute = 0) => new Date(2027, month - 1, day, hour, minute).getTime();

test("the weather of a region comes as often as its station has counted it", () => {
  for (const biome of biomes) {
    const { shares } = CLIMATES[biome], count = new Map<string, number>();
    let hours = 0;
    for (let land = 1; land <= 60; land++) for (let day = 1; day <= 28; day += 2) for (let hour = 0; hour < 24; hour += 3) {
      const weather = weatherAt({ biome, land }, at(1, day, hour));
      count.set(weather, (count.get(weather) ?? 0) + 1);
      hours++;
    }
    for (const weather of ["rain", "snow", "cloud"] as const) expect(Math.abs((count.get(weather) ?? 0) / hours - (shares[weather]?.[0] ?? 0) / 1000)).toBeLessThan(0.035);
  }
  // It never snows in Da Nang.
  for (let hour = 0; hour < 9000; hour++) expect(weatherAt({ biome: "beach", land: 3 }, at(1, 1, 0) + hour * HOUR)).not.toBe("snow");
});

test("the weather stays for a while and is the same for everyone who looks", () => {
  let changes = 0;
  for (let hour = 0; hour < 3000; hour++) changes += Number(weatherAt({ biome: "hills", land: 5 }, at(1, 1, 0) + hour * HOUR) !== weatherAt({ biome: "hills", land: 5 }, at(1, 1, 0) + (hour + 1) * HOUR));
  expect(changes / 3000).toBeLessThan(0.3);
  expect(weatherAt({ biome: "hills", land: 5 }, at(3, 3, 9))).toBe(weatherAt({ biome: "hills", land: 5 }, at(3, 3, 9)));
});

test("the sun of Inari stays down in December and up in June", () => {
  expect(sunHeight({ biome: "lake" }, at(12, 21, 12))).toBeLessThan(0);
  expect(sunHeight({ biome: "lake" }, at(6, 21, 0))).toBeGreaterThan(0);
  expect(sunHeight({ biome: "beach" }, at(6, 21, 12))).toBeGreaterThan(80);
});

test("the longer a session, the more it finds, and one of 15 minutes hardly ever does", () => {
  const found = (minutes: number) => {
    let times = 0;
    // A night in October over Inari.
    for (let i = 0; i < 20_000; i++) times += Number(huntAt({ biome: "lake", land: 1 + i % 50 }, { id: `a${i}`, from: at(10, 1 + i % 28, 21), minutes }, at(10, 1 + i % 28, 23)) !== null);
    return times / 20_000;
  };
  const chances = [15, 30, 45, 60, 90].map(found);
  for (let i = 1; i < chances.length; i++) expect(chances[i]).toBeGreaterThan(chances[i - 1]);
  expect(chances[0]).toBeLessThan(0.02);
  expect(chances[4]).toBeLessThan(MOST_LUCK);
});

test("what a session has found stays found, and waits for its quarter of an hour", () => {
  const from = at(10, 5, 21), place = { biome: "lake" as const, land: 9 };
  const id = Array.from({ length: 2000 }, (_, i) => `b${i}`).find((name) => (huntAt(place, { id: name, from, minutes: 90 }, from + 2 * HOUR)?.minute ?? 0) >= 30);
  // That night over this land may be cloudy. Then there is nothing to find, and another land is needed here.
  expect(id).toBeDefined();
  const hunt = { id: id!, from, minutes: 90 }, found = huntAt(place, hunt, from + 2 * HOUR)!;
  expect(huntAt(place, hunt, found.at - 1)).toBeNull();
  expect(huntAt(place, hunt, found.at)).toEqual(found);
  expect(huntAt(place, hunt, found.at + 5 * DAY)).toEqual(found);
});

test("a sight needs its condition: no aurora by day or away from the north, no blossom in autumn", () => {
  for (let i = 0; i < 30_000; i++) {
    const biome = biomes[i % biomes.length], from = at(1, 1, 0) + i * 7.3 * HOUR, sight = huntAt({ biome, land: 2 }, { id: `c${i}`, from, minutes: 90 }, from + 2 * HOUR);
    if (!sight) continue;
    const time = new Date(sight.at);
    if (sight.weather === "aurora") { expect(biome).toBe("lake"); expect(sunHeight({ biome }, sight.at)).toBeLessThan(0); }
    if (sight.weather === "petals") { expect(biome).toBe("zen"); expect(time.getMonth()).toBe(3); }
    if (sight.weather === "sandstorm") { expect(["desert", "savanna"]).toContain(biome); expect(["dust", "wind"]).toContain(weatherAt({ biome, land: 2 }, sight.at)); }
    if (sight.weather === "rainbow") expect(sunHeight({ biome }, sight.at - 60_000)).toBeGreaterThan(0);
  }
  expect(luckOf({ biome: "beach" }, "aurora")).toBe(0);
});

test("the table of how often one sees it is what the code gives", () => {
  const YEARS = 120;
  for (const biome of biomes as GardenBiome[]) {
    const count = new Map<string, number>();
    for (let day = 0; day < 365 * YEARS; day++) {
      const from = at(1, 1, 0) + day * DAY + (7 + (day * 0.618034 % 1) * 16) * HOUR, place = { biome, land: 1 + day % 50 };
      const weather = huntAt(place, { id: `d${day}${biome}`, from, minutes: 90 }, from + 1.5 * HOUR)?.weather ?? weatherAt(place, from + 1.5 * HOUR);
      count.set(weather, (count.get(weather) ?? 0) + 1);
    }
    for (const weather of sightsOf(biome)) {
      const expected = yearlyOf(biome, weather)!;
      // Four times the spread that chance gives.
      expect(Math.abs((count.get(weather) ?? 0) / YEARS - expected), `${weather} in ${biome}`).toBeLessThan(4 * Math.sqrt(expected / YEARS) + 0.08 * expected + 0.02);
    }
  }
});

test("a sight is as rare as in real life", () => {
  expect(sightRarity("hills", "rain")).toBeNull();
  expect(sightRarity("hills", "snow")).toBeNull();
  expect(sightRarity("zen", "snow")).toBe("Rare");
  expect(sightRarity("hills", "rainbow")).toBe("Rare");
  expect(sightRarity("zen", "rainbow")).toBe("Mythic");
  expect(sightRarity("lake", "aurora")).toBe("Epic");
  expect(sightRarity("lake", "blizzard")).toBe("Mythic");
});
