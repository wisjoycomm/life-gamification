import { expect, test } from "vitest";
import { describeTree, generateProceduralTree, SPECIES_VARIANTS, TREE_SPECIES } from "../focus/garden-pcg";
import { ALBUM, ALBUM_SIZE, countKinds, describeForest, oneIn, traitsFor, treeOf } from "./kinds";

const minutes = { grownMinutes: 1, targetMinutes: 1 };

test("the quick description says the same as the tree that grows", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const tree = { seed: seed % 8 === 0 ? 0xface0000 + seed : seed * 7919, species: TREE_SPECIES[(seed >> 3) % 8].id, variantIndex: seed % 3 === 0 ? seed : undefined };
    const grown = generateProceduralTree(tree.seed, tree), told = describeTree(tree);
    expect([told.name, told.mutation, told.rare?.rarity ?? null, told.rare?.label ?? null], JSON.stringify(tree))
      .toEqual([grown.variantName, grown.mutation, grown.rarity, grown.rarityLabel]);
    expect(told.wonders).toEqual(grown.wonders.map(({ kind }) => kind));
  }
});

test("the album has every color, form and wonder once, and each picture shows what its name says", () => {
  const items = ALBUM.flatMap(({ items: list }) => list);
  expect(ALBUM_SIZE).toBe(38 + 16 + 8 + 6 + 6);
  expect(new Set(items.map(({ id }) => id)).size).toBe(ALBUM_SIZE);
  for (const { id, kind, nth, has } of items) {
    const tree = treeOf(kind, nth);
    expect(has({ ...describeTree(tree), species: tree.species }), id).toBe(true);
    expect(traitsFor(kind.variant), id).toContain(kind.trait);
  }
});

test("every mix of a species, a color and a trait can be looked at, and another one of the same kind", () => {
  for (const { id: species } of TREE_SPECIES) {
    for (const variant of [...SPECIES_VARIANTS[species].keys(), "mystery" as const]) {
      for (const trait of traitsFor(variant)) {
        const [first, second] = [0, 1].map((nth) => treeOf({ species, variant, trait }, nth));
        expect(second.seed).toBeGreaterThan(first.seed);
        for (const tree of [first, second]) {
          const { variant: color, mutation, wonders } = describeTree(tree);
          expect(color).toBe(variant);
          expect(trait === "none" ? mutation : [mutation, ...wonders]).toEqual(trait === "none" ? "none" : expect.arrayContaining([trait]));
        }
      }
    }
  }
});

test("the collection counts grown trees of any number", () => {
  const forest = Array.from({ length: 400 }, (_, i) => ({ seed: i === 7 ? 0xface0001 : i + 1, species: TREE_SPECIES[i % 8].id, ...minutes, completedAt: i }));
  const trees = describeForest(forest);
  const counts = countKinds(trees);
  expect(TREE_SPECIES.map(({ id }) => ALBUM.find((section) => section.id === id)!.items.reduce((sum, item) => sum + counts.get(item.id)!, 0))).toEqual([50, 50, 50, 50, 50, 50, 50, 50]);
  expect(counts.get(`${TREE_SPECIES[7 % 8].id}-mystery`)).toBe(1);
  expect(countKinds([]).get("oak-0")).toBe(0);
});

test("the odds in the album are the ones of the generator", () => {
  // 18% of the seeds get a form, and the weights share them out.
  expect(oneIn("twin_trunks")).toBeCloseTo(1 / (0.18 * 3 / 12.5), -1);
  expect(oneIn("ancient_banyan")).toBeGreaterThan(55);
  expect(oneIn("ancient_banyan")).toBeLessThan(85);
  expect(oneIn("bird_nest")).toBeLessThan(oneIn("owl_hollow"));
});
