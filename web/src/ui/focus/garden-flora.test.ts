import { expect, test } from "vitest";
import { inRootClearing, meadowCarpet } from "./garden-flora";
import { GARDEN_BIOMES } from "./garden-pcg";

test("the same seed gives the same meadow, and nothing grows over the roots", () => {
  for (const { id: biome } of GARDEN_BIOMES) {
    const { tufts, flowers } = meadowCarpet(42, biome);
    expect(meadowCarpet(42, biome)).toEqual({ tufts, flowers });
    expect(tufts.length).toBeGreaterThan(20);
    expect(tufts.length).toBeLessThan(1400);
    expect(tufts.some(({ x, y }) => inRootClearing(x, y))).toBe(false);
  }
});

test("a lush meadow keeps what grew there and adds to it", () => {
  const plain = meadowCarpet(7, "hills"), lush = meadowCarpet(7, "hills", true);
  expect(lush.tufts.slice(0, plain.tufts.length)).toEqual(plain.tufts);
  expect(lush.flowers.slice(0, plain.flowers.length)).toEqual(plain.flowers);
  expect(lush.tufts.length).toBeGreaterThan(plain.tufts.length);
  expect(lush.flowers.length).toBeGreaterThan(plain.flowers.length);
});

test("sand and gravel stay open in front of the tree, and grass on the cliff stays on the top", () => {
  expect(meadowCarpet(3, "beach").tufts.every(({ x }) => Math.abs(x - 175) >= 118)).toBe(true);
  expect(meadowCarpet(3, "cliff").tufts.every(({ y }) => y <= 188)).toBe(true);
});
