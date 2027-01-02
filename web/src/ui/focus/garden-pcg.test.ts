import { isPalm } from "./tree-palm";
import { expect, test } from "vitest";
import {
  AVERAGE_TREE_GROWTH_MINUTES,
  growsIn,
  COLOR_SHOWS,
  computeCelestial,
  computeMoonPhase,
  findSeedForMutation,
  findSeedForWonder,
  GARDEN_BIOMES,
  generateForestSlots,
  generateMeadowLayout,
  generateProceduralTree,
  getSpeciesVariants,
  isMysterySeed,
  growthStage,
  GROWTH_STAGES,
  hashSeed,
  MAX_FOREST_TREES,
  rollTreeMutation,
  rollTreeWonders,
  sampleFarHillY,
  sampleMeadowY,
  sampleMidHillY,
  shownRarity,
  SPECIES_VARIANTS,
  rollMysterySeed,
  TREE_MUTATIONS,
  TREE_SPECIES,
  TREE_WONDERS,
  type ProceduralTree,
} from "./garden-pcg";
import { branchGrowth, clumpAt, tipAt } from "./tree-crown";

const leafCount = (tree: ProceduralTree) => tree.clumps.reduce((sum, { sprays }) => sum + sprays.length, tree.strands.length);
/** The clumps of leaves that are out when the tree has grown to `m`. */
const crownAt = (tree: ProceduralTree, m: number) => tree.clumps.map((clump) => clumpAt(tree, clump, m)).filter(({ full, rx }) => full > 0 && rx > 0);

test("procedural tree generation is deterministic, bounded, and spans all species", () => {
  const a = generateProceduralTree(42);
  const b = generateProceduralTree(42);
  const c = generateProceduralTree(99991);

  expect(a).toEqual(b);
  expect(a.branches[0].w0).toBeGreaterThanOrEqual(11);
  expect(a.branches.length).toBeGreaterThanOrEqual(45);
  expect(a.branches.some((seg) => seg.depth === 4)).toBe(true);
  expect(leafCount(a)).toBeGreaterThanOrEqual(160);
  expect(c.branches).not.toEqual(a.branches);

  // A tree is mature when all its minutes are there, not a little before.
  const stages = [0, 0.03, 0.1, 0.25, 0.5, 0.75, 0.99, 1].map((progress) => GROWTH_STAGES[growthStage(progress)].label.en);
  expect(stages).toEqual(["Seed", "Seed", "Sprout", "Sapling", "Branching", "Lush", "Lush", "Mature"]);

  const seenSpecies = new Set<string>();
  for (let i = 1; i <= 50; i++) {
    const tree = generateProceduralTree(hashSeed(`seed-${i}`));
    seenSpecies.add(tree.species);
    for (const seg of tree.branches) {
      expect(Number.isFinite(seg.x0) && Number.isFinite(seg.y1)).toBe(true);
      expect(seg.startM).toBeGreaterThanOrEqual(0);
      expect(seg.endM).toBeLessThanOrEqual(1);
      expect(seg.startM).toBeLessThan(seg.endM);
    }
    for (const { x, y, rx, ry } of tree.clumps) expect(Number.isFinite(x) && Number.isFinite(y) && rx > 0 && ry > 0).toBe(true);
  }
  expect(seenSpecies.size).toBe(5);

  const blossomHero = generateProceduralTree(777, { species: "blossom" });
  expect(blossomHero.adornments.filter((ad) => ad.kind === "flower").length).toBeGreaterThanOrEqual(40);

  const fruitHero = generateProceduralTree(888, { species: "fruit" });
  expect(fruitHero.adornments.filter((ad) => ad.kind === "fruit").length).toBeGreaterThanOrEqual(24);

  const blossomVariants = new Set<string>();
  for (let i = 1; i <= 25; i++) {
    blossomVariants.add(generateProceduralTree(hashSeed(`var-${i}`), { species: "blossom" }).variantName.en);
  }
  expect(blossomVariants.size).toBeGreaterThanOrEqual(3);

  const meadow = generateMeadowLayout(42);
  expect(meadow.grass.length).toBe(12);
  expect(meadow.clouds.map(({ depth }) => depth)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]);

  const forcedA = generateProceduralTree(101, { species: "blossom" });
  const forcedB = generateProceduralTree(202, { species: "blossom" });
  expect(forcedA.species).toBe("blossom");
  expect(forcedB.species).toBe("blossom");
  expect(forcedA.branches).not.toEqual(forcedB.branches);

  const dawn = computeCelestial(6);
  expect(dawn.kind).toBe("sun");
  expect(dawn.x).toBeCloseTo(42, 4);
  expect(dawn.twilight).toBeCloseTo(1, 4);

  const noon = computeCelestial(12);
  expect(noon.kind).toBe("sun");
  expect(noon.x).toBeCloseTo(175, 4);
  expect(noon.y).toBeCloseTo(26, 4);
  expect(noon.daylight).toBe(1);
  expect(noon.starAlpha).toBe(0);

  const dusk = computeCelestial(18);
  expect(dusk.kind).toBe("moon");
  expect(dusk.x).toBeCloseTo(42, 4);
  expect(dusk.twilight).toBeCloseTo(1, 4);

  const midnight = computeCelestial(0);
  expect(midnight.kind).toBe("moon");
  expect(midnight.x).toBeCloseTo(175, 4);
  expect(midnight.y).toBeCloseTo(30, 4);
  expect(midnight.daylight).toBe(0);
  expect(midnight.starAlpha).toBe(1);

  const realFull = computeMoonPhase(new Date(Date.UTC(2024, 8, 18, 2, 34)));
  expect(realFull.label).toBe("Full Moon");
  expect(realFull.illumination).toBeGreaterThan(0.98);
  expect(realFull.lunarDay).toBeGreaterThanOrEqual(14);
  expect(realFull.lunarDay).toBeLessThanOrEqual(16);

  const realNew = computeMoonPhase(new Date(Date.UTC(2024, 8, 3, 1, 55)));
  expect(realNew.label).toBe("New Moon");
  expect(realNew.illumination).toBeLessThan(0.03);

  const ovNew = computeMoonPhase(new Date(), 0.0);
  expect(ovNew.label).toBe("New Moon");
  expect(ovNew.illumination).toBeCloseTo(0, 4);

  const ovCrescent = computeMoonPhase(new Date(), 0.12);
  expect(ovCrescent.label).toBe("Waxing Crescent");
  expect(ovCrescent.waxing).toBe(true);

  const ovQuarter = computeMoonPhase(new Date(), 0.25);
  expect(ovQuarter.label).toBe("First Quarter");
  expect(ovQuarter.illumination).toBeCloseTo(0.5, 2);

  const ovFull = computeMoonPhase(new Date(), 0.5);
  expect(ovFull.label).toBe("Full Moon");
  expect(ovFull.illumination).toBeCloseTo(1, 4);

  const ovLastQ = computeMoonPhase(new Date(), 0.75);
  expect(ovLastQ.label).toBe("Last Quarter");
  expect(ovLastQ.waxing).toBe(false);

  const ovWaning = computeMoonPhase(new Date(), 0.88);
  expect(ovWaning.label).toBe("Waning Crescent");
  expect(ovWaning.waxing).toBe(false);

  const forestSeeds = Array.from({ length: 50 }, (_, i) => hashSeed(`tree-${i}`));
  const slots = generateForestSlots(50, forestSeeds);
  expect(slots).toHaveLength(MAX_FOREST_TREES);
  const nearSlots = slots.filter((s) => s.tier === "near");
  const farSlots = slots.filter((s) => s.tier === "far");
  expect(nearSlots).toHaveLength(12);
  expect(farSlots).toHaveLength(24);
  for (const s of nearSlots) {
    expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true);
    expect(s.x < 134 || s.x > 216).toBe(true);
  }

  for (let i = 1; i <= 10; i++) {
    const seed = hashSeed(`terrain-${i}`);
    const seedMeadow = generateMeadowLayout(seed);
    const seedSlots = generateForestSlots(MAX_FOREST_TREES, forestSeeds, {
      farY: seedMeadow.farY,
      midY: seedMeadow.midY,
    });
    for (const s of seedSlots) {
      if (s.tier === "near") {
        expect(s.y).toBeGreaterThanOrEqual(sampleMidHillY(s.x, seedMeadow.midY) + 4.5);
      } else {
        expect(s.y).toBeGreaterThanOrEqual(sampleFarHillY(s.x, seedMeadow.farY) + 4);
      }
    }
    for (const tuft of seedMeadow.grass) {
      expect(tuft.y).toBeGreaterThanOrEqual(sampleMeadowY(tuft.x) + 4);
    }
    for (const flower of seedMeadow.flowers) {
      expect(flower.y).toBeGreaterThanOrEqual(sampleMeadowY(flower.x) + 4);
    }
  }

  for (const biome of GARDEN_BIOMES) {
    const biomeSlots = generateForestSlots(MAX_FOREST_TREES, forestSeeds, {
      farY: meadow.farY,
      midY: meadow.midY,
      biome: biome.id,
    });
    expect(biomeSlots).toHaveLength(MAX_FOREST_TREES);
    for (const s of biomeSlots) {
      expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true);
      expect(s.y).toBeGreaterThanOrEqual(115);
      expect(s.y).toBeLessThanOrEqual(205);
      if (s.tier === "near") {
        expect(s.x < 134 || s.x > 216).toBe(true);
      }
    }
  }

  const growthDurations = TREE_SPECIES.map((s) => s.growthMinutes);
  const atHome = TREE_SPECIES.filter(({ id }) => growsIn(id, "hills")), avgGrowth = atHome.reduce((acc, { growthMinutes }) => acc + growthMinutes, 0) / atHome.length;
  expect(avgGrowth).toBe(AVERAGE_TREE_GROWTH_MINUTES);
  expect(new Set(growthDurations).size).toBe(TREE_SPECIES.length);

  const variantTotal = TREE_SPECIES.reduce((acc, s) => acc + getSpeciesVariants(s.id).length, 0);
  expect(variantTotal).toBe(38);

  const flameA = generateProceduralTree(42, { species: "blossom", variantIndex: 2 });
  const sakuraB = generateProceduralTree(42, { species: "blossom", variantIndex: 0 });
  expect(flameA.variantName).toBe(SPECIES_VARIANTS.blossom[2].name);
  expect(sakuraB.variantName).toBe(SPECIES_VARIANTS.blossom[0].name);
  expect(flameA.branches).toEqual(sakuraB.branches);

  const seeds10 = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109];
  const avgMetric = (speciesId: "oak" | "blossom" | "fruit" | "willow" | "pine", fn: (t: ReturnType<typeof generateProceduralTree>) => number) => {
    const vals = seeds10.map((s) => fn(generateProceduralTree(s, { species: speciesId })));
    return vals.reduce((acc, v) => acc + v, 0) / vals.length;
  };

  expect(avgMetric("oak", (t) => t.branches[0].w0)).toBeGreaterThan(avgMetric("blossom", (t) => t.branches[0].w0));
  expect(avgMetric("fruit", (t) => Math.abs(t.branches[0].y1))).toBeLessThan(avgMetric("oak", (t) => Math.abs(t.branches[0].y1)));
  expect(avgMetric("blossom", (t) => Math.abs(t.branches[0].x1))).toBeGreaterThan(avgMetric("pine", (t) => Math.abs(t.branches[0].x1)));

  // Only a willow has twigs that hang down, and only a pine has rings of boughs that get shorter towards the tip.
  expect(TREE_SPECIES.map(({ id }) => [id, generateProceduralTree(100, { species: id }).strands.length > 40])).toEqual(TREE_SPECIES.map(({ id }) => [id, id === "willow"]));
  const rings = generateProceduralTree(100, { species: "pine" }).clumps;
  expect(rings.every(({ skirt }) => skirt)).toBe(true);
  expect(rings[0].rx).toBeGreaterThan(rings[rings.length - 1].rx * 2.5);

  const intraSeeds = [101, 202, 303, 404, 505, 606, 707, 808];
  for (const sp of TREE_SPECIES) {
    const sampleTrees = intraSeeds.map((seed) => generateProceduralTree(seed, { species: sp.id }));
    const branchCounts = sampleTrees.map((t) => t.branches.length);
    const heights = sampleTrees.map((t) => Math.max(...t.branches.map((b) => -b.y1), ...t.clumps.map((c) => c.ry - c.y)));
    const widths = sampleTrees.map((t) => {
      const xs = [...t.branches.flatMap((b) => [b.x0, b.x1]), ...t.clumps.flatMap((c) => [c.x - c.rx, c.x + c.rx])];
      return Math.max(...xs) - Math.min(...xs);
    });
    expect(new Set(branchCounts).size, `${sp.id} branch counts`).toBeGreaterThanOrEqual(3);
    expect(Math.max(...heights) / Math.min(...heights), `${sp.id} height range`).toBeGreaterThanOrEqual(1.15);
    expect(Math.max(...widths) / Math.min(...widths), `${sp.id} width range`).toBeGreaterThanOrEqual(1.12);
  }

  let mutCount = 0;
  const seenMutations = new Set<string>();
  for (let s = 1; s <= 500; s++) {
    const rolled = rollTreeMutation(s);
    expect(rollTreeMutation(s)).toBe(rolled);
    if (rolled !== "none") {
      mutCount++;
      seenMutations.add(rolled);
    }
  }
  const mutRate = mutCount / 500;
  expect(mutRate).toBeGreaterThanOrEqual(0.10);
  expect(mutRate).toBeLessThanOrEqual(0.28);
  expect(seenMutations.size).toBe(TREE_MUTATIONS.length);

  for (const mut of TREE_MUTATIONS) {
    const matchedSeed = findSeedForMutation(mut.id, 1);
    expect(generateProceduralTree(matchedSeed).mutation).toBe(mut.id);

    for (const sp of TREE_SPECIES) {
      const mTree = generateProceduralTree(matchedSeed, { species: sp.id, mutation: mut.id });
      expect(mTree.mutation).toBe(mut.id);
      expect(mTree.mutationLabel).toBe(mut.label);
      expect(mTree.mutationRarity).toBe(mut.rarity);
      // The boughs of a pine are rings of leaves, not branches, and a palm has only its trunk and its fronds.
      if (sp.id === "pine") expect(mTree.clumps.length, `${mut.id}: rings of a pine`).toBeGreaterThanOrEqual(7);
      else if (isPalm(sp.id)) expect(mTree.branches.filter(({ frond }) => frond).length, `${mut.id}: fronds of a palm`).toBeGreaterThanOrEqual(14);
      else expect(mTree.branches.length, `${mut.id}:${sp.id} branches`).toBeGreaterThanOrEqual(35);
      expect(leafCount(mTree), `${mut.id}:${sp.id} leaves`).toBeGreaterThanOrEqual(120);
      if (sp.id !== "pine" && !isPalm(sp.id)) expect(mTree.branches.some((seg) => seg.depth === 4), `${mut.id}:${sp.id} depth 4`).toBe(true);
      for (const seg of mTree.branches) {
        expect(Number.isFinite(seg.x0) && Number.isFinite(seg.y1)).toBe(true);
      }

      if (mut.id === "twin_trunks" || mut.id === "heart_arch") {
        expect(mTree.branches.filter((seg) => seg.depth === 0).length, `${mut.id}:${sp.id} dual trunks`).toBe(2);
      }
      if (mut.id === "ancient_banyan") {
        expect(mTree.aerialRoots.length, `${mut.id}:${sp.id} roots`).toBeGreaterThanOrEqual(5);
        expect(mTree.glowOrbs.length, `${mut.id}:${sp.id} orbs`).toBeGreaterThanOrEqual(6);
      }
      if (mut.id === "lantern_canopy") {
        expect(mTree.glowOrbs.length, `${mut.id}:${sp.id} lanterns`).toBeGreaterThanOrEqual(6);
        expect(mTree.glowOrbs.every((o) => (o.stemLen ?? 0) > 0)).toBe(true);
      }
      if (mut.id === "heart_arch") {
        expect(mTree.glowOrbs.length, `${mut.id}:${sp.id} heart orbs`).toBeGreaterThanOrEqual(4);
      }
    }
  }
});

test("rare tree wonders spawn at low rate, span all kinds, and anchor cleanly", () => {
  const seenWonders = new Set<string>();
  let normalSamples = 0;
  let normalWithWonder = 0;

  for (let s = 1; s <= 500; s++) {
    const mut = rollTreeMutation(s);
    const rolled = rollTreeWonders(s, mut);
    expect(rollTreeWonders(s, mut)).toEqual(rolled);
    for (const kind of rolled) seenWonders.add(kind);
    if (mut === "none") {
      normalSamples++;
      if (rolled.length > 0) normalWithWonder++;
    }
  }

  const rareRate = normalWithWonder / normalSamples;
  expect(rareRate).toBeGreaterThanOrEqual(0.05);
  expect(rareRate).toBeLessThanOrEqual(0.24);
  expect(seenWonders.size).toBe(TREE_WONDERS.length);

  for (const w of TREE_WONDERS) {
    const matchedSeed = findSeedForWonder(w.id, 1);
    const tree = generateProceduralTree(matchedSeed);
    expect(tree.wonders.some((item) => item.kind === w.id)).toBe(true);
    expect(tree.rarity).not.toBeNull();
    expect(tree.rarityLabel?.en).toContain(w.label.en);
    expect(tree.rarityLabel?.vi).toContain(w.label.vi);
    for (const item of tree.wonders) {
      expect(Number.isFinite(item.x) && Number.isFinite(item.y) && item.scale > 0).toBe(true);
    }
  }

  const epicTree = generateProceduralTree(findSeedForMutation("twisted_spiral", 1));
  expect(epicTree.wonders.length).toBeGreaterThanOrEqual(1);
  expect(epicTree.rarity === "Epic" || epicTree.rarity === "Mythic").toBe(true);

  const mythicTree = generateProceduralTree(findSeedForMutation("ancient_banyan", 1));
  expect(mythicTree.wonders.length).toBeGreaterThanOrEqual(3);
  expect(mythicTree.rarity).toBe("Mythic");
});

test("leaves cover the ends of the branches at every age from the sapling on, and only get more", () => {
  for (const { id } of TREE_SPECIES) {
    for (const seed of [1, 42, 101, 777, 4242]) {
      const tree = generateProceduralTree(seed, { species: id });
      let before = 0;
      for (let step = 0; step <= 21; step++) {
        const m = COLOR_SHOWS + (1 - COLOR_SHOWS) * (step / 21), crown = crownAt(tree, m), name = `${id}#${seed} at ${m.toFixed(2)}`;
        const leaves = crown.reduce((sum, { rx, ry, full }) => sum + rx * ry * full, 0);
        expect(leaves, name).toBeGreaterThan(before * 0.999);
        before = leaves;
        if (id === "pine") {
          // Its last ring climbs with the tip, so a pine never ends in a bare pole.
          const tops = tree.clumps.flatMap((clump) => clump.skirt?.top ? [Math.abs(clumpAt(tree, clump, m).y - tipAt(tree.branches, clump.ends[0], m).y)] : []);
          expect(tops.length, name).toBeGreaterThan(0);
          expect(Math.max(...tops), name).toBeLessThan(3);
          continue;
        }
        const out = tree.branches.map((seg) => branchGrowth(seg, m) > 0);
        tree.branches.forEach((_, index) => {
          if (!out[index] || tree.branches.some(({ parent }, child) => parent === index && out[child])) return;
          const { x, y } = tipAt(tree.branches, index, m);
          expect(Math.min(...crown.map((clump) => Math.hypot((x - clump.x) / clump.rx, (y - clump.y) / clump.ry))), `${name}, branch ${index}`).toBeLessThan(isPalm(id) ? 1.6 : 1.3); // The oval around a bent feather is a rough one. Its leaflets sit on the rib.
        });
      }
    }
  }
});

test("a tree shows its form when it branches out and its wonders when it is lush", () => {
  const tree = generateProceduralTree(findSeedForMutation("ancient_banyan", 1));
  expect(shownRarity(tree, 0)).toBeNull();
  expect(shownRarity(tree, 0.35)).toBeNull();
  expect(shownRarity(tree, 0.36)?.label.en).toBe("Ancient Banyan");
  expect(shownRarity(tree, 0.64)).toEqual({ rarity: tree.rarity, label: tree.rarityLabel });
  const plain = Array.from({ length: 200 }, (_, i) => generateProceduralTree(i + 1)).find(({ mutation, wonders }) => mutation === "none" && wonders.length === 1)!;
  expect(shownRarity(plain, 0.5)).toBeNull();
  expect(shownRarity(plain, 1)?.rarity).toBe("Rare");
});

test("a grown tree keeps its place in the forest when others come", () => {
  const seeds = Array.from({ length: MAX_FOREST_TREES }, (_, i) => hashSeed(`tree-${i}`));
  const { farY, midY } = generateMeadowLayout(7);
  expect([generateMeadowLayout(8).farY, generateMeadowLayout(8).midY]).toEqual([farY, midY]);
  for (const { id: biome } of GARDEN_BIOMES) {
    const full = generateForestSlots(MAX_FOREST_TREES, seeds, { farY, midY, biome });
    for (const count of [1, 5, 12, 20]) expect(generateForestSlots(count, seeds.slice(0, count), { farY, midY, biome })).toEqual(full.slice(0, count));
  }
});

test("all leaves and adornments stay attached near generated branches", () => {
  const samplePoints = (branches: ProceduralTree["branches"]) => {
    const pts: { x: number; y: number }[] = [];
    for (const seg of branches) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const inv = 1 - t;
        pts.push({
          x: inv * inv * seg.x0 + 2 * inv * t * seg.cx + t * t * seg.x1,
          y: inv * inv * seg.y0 + 2 * inv * t * seg.cy + t * t * seg.y1,
        });
      }
    }
    return pts;
  };
  const nearestDist = (x: number, y: number, pts: { x: number; y: number }[]) => {
    let best = Infinity;
    for (const p of pts) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < best) best = d;
    }
    return best;
  };

  for (const sp of TREE_SPECIES) {
    for (const seed of [42, 101, 777, 888]) {
      const tree = generateProceduralTree(seed, { species: sp.id });
      const pts = samplePoints(tree.branches);
      for (const clump of tree.clumps) {
        expect(nearestDist(clump.x, clump.y, pts), `${sp.id}#${seed} leaves`).toBeLessThanOrEqual(10.5);
      }
      for (const ad of tree.adornments) {
        expect(tree.clumps[ad.clump].skirt || Math.hypot(ad.u, ad.v) < 1, `${sp.id}#${seed} adornment`).toBeTruthy();
      }
    }
  }

  for (const mut of TREE_MUTATIONS) {
    for (const sp of TREE_SPECIES) {
      const tree = generateProceduralTree(findSeedForMutation(mut.id, 1), { species: sp.id, mutation: mut.id });
      const pts = samplePoints(tree.branches);
      for (const clump of tree.clumps) {
        expect(nearestDist(clump.x, clump.y, pts), `${mut.id}:${sp.id} leaves`).toBeLessThanOrEqual(10.5);
      }
    }
  }
});

test("a Mystery Seed always grows an Epic or Mythic form in colors no other tree has", () => {
  const free = new Set(TREE_SPECIES.flatMap(({ id }) => getSpeciesVariants(id).map(({ name }) => name.en)));
  const rarities = new Set<string | null>();
  const names = new Set<string>();
  for (let n = 0; n < 200; n++) {
    const tree = generateProceduralTree(0xface0000 + n * 300, { species: TREE_SPECIES[n % TREE_SPECIES.length].id, variantIndex: 2 });
    rarities.add(tree.mutationRarity);
    names.add(tree.variantName.en);
  }
  expect([...rarities].sort()).toEqual(["Epic", "Mythic"]);
  expect(names.size).toBe(TREE_SPECIES.length);
  expect([...names].filter((name) => free.has(name))).toEqual([]);
  expect(isMysterySeed(rollMysterySeed())).toBe(true);
  expect([1, 42, 0x7fffffff].filter(isMysterySeed)).toEqual([]); // Every other new seed is in this range.
});
