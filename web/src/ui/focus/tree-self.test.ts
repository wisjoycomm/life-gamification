import { expect, test } from "vitest";
import { describeTree, generateProceduralTree, isMysterySeed, isPlainSeed, rollMysterySeed, rollSeed, SPECIES_VARIANTS, TREE_SPECIES, treeCode, treeSelfOf, withSelf } from "./garden-pcg";
import { colorsOfSelf, fromLch, rollTreeSelf, secondAt, shiftColor, toLch } from "./tree-self";

const far = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

test("a tree without a self is exactly its kind, as every tree was before", () => {
  for (const seed of [1, 42, 0x7fffffff, 0xface0001, 0xffffffff]) expect(treeSelfOf(seed)).toBeNull();
  const tree = generateProceduralTree(42, { species: "oak", variantIndex: 1 });
  expect(tree.self).toBeNull();
  expect(tree.colors).toBe(SPECIES_VARIANTS.oak[1]);
});

test("trees of one kind share their form and name, and no two of them look the same", () => {
  for (const { id: species } of TREE_SPECIES) {
    const kind = 11, plain = generateProceduralTree(kind, { species }), looks = new Set<string>();
    for (let self = 1; self <= 30; self++) {
      const seed = withSelf(kind, self), tree = generateProceduralTree(seed, { species });
      expect(describeTree({ seed, species })).toEqual(describeTree({ seed: kind, species }));
      expect([tree.branches, tree.clumps, tree.variantName, tree.wonders.map(({ kind: wonder }) => wonder)]).toEqual([plain.branches, plain.clumps, plain.variantName, plain.wonders.map(({ kind: wonder }) => wonder)]);
      looks.add([...tree.colors.foliage, ...tree.colors.bark, tree.colors.adornmentPrimary, tree.adornments.length].join());
    }
    expect(looks.size).toBe(30);
  }
});

test("the same seed always gives the same tree", () => {
  const seed = withSelf(77, 1234);
  expect(generateProceduralTree(seed, { species: "fruit" })).toEqual(generateProceduralTree(seed, { species: "fruit" }));
});

test("new seeds have a self, stay whole numbers, and keep what their kind says", () => {
  for (let i = 0; i < 500; i++) {
    const seed = rollSeed(), mystery = rollMysterySeed();
    expect([seed, mystery].every(Number.isSafeInteger)).toBe(true);
    expect([treeSelfOf(seed), treeSelfOf(mystery)]).not.toContain(null);
    expect([isMysterySeed(seed), isMysterySeed(mystery)]).toEqual([false, true]);
    expect(isPlainSeed(seed)).toBe(isPlainSeed(seed >>> 0));
  }
});

test("the leaves of a tree stay near the color that gives the kind its name", () => {
  for (let n = 0; n < 400; n++) {
    let state = n * 7919 + 1;
    const self = rollTreeSelf(() => (state = (state * 48271) % 0x7fffffff) / 0x7fffffff), kind = SPECIES_VARIANTS[TREE_SPECIES[n % 5].id][n % 4];
    const own = colorsOfSelf(kind, self);
    own.foliage.forEach((color, i) => {
      expect(far(toLch(color).h, toLch(kind.foliage[i]).h)).toBeLessThan(42);
      expect(Math.abs(toLch(color).l - toLch(kind.foliage[i]).l)).toBeLessThan(0.09);
    });
    for (const [x, y] of [[-1, -1], [0, 0], [1, 1]]) { const part = secondAt(self, x, y, 0.5); expect(part >= 0 && part <= 1).toBe(true); }
  }
});

test("a color comes back from OKLCH as it was, and one that no screen has gets paler", () => {
  for (const color of [0x1c4a39, 0xfde0e8, 0xffffff, 0x000000, 0xf97316]) { const { l, c, h } = toLch(color); expect(fromLch(l, c, h)).toBe(color); }
  expect(shiftColor(0x808080, { hue: 90 })).toBe(0x808080);
  const wild = fromLch(0.7, 0.9, 200);
  expect(wild >= 0 && wild <= 0xffffff).toBe(true);
});

test("the code of a tree says its kind first and its self after it", () => {
  expect(treeCode(35, "oak", 0)).toBe("OAK-01-Z");
  expect(treeCode(withSelf(35, 36), "oak", 0)).toBe("OAK-01-Z-10");
  expect(treeCode(withSelf(35, 37), "willow", "mystery")).toBe("WIL-X-Z-11");
});
