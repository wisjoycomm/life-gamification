import { expect, test } from "vitest";
import {
  AVERAGE_TREE_GROWTH_MINUTES,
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
  growthStageLabel,
  hashSeed,
  MAX_FOREST_TREES,
  rollTreeMutation,
  rollTreeWonders,
  sampleFarHillY,
  sampleMeadowY,
  sampleMidHillY,
  SPECIES_VARIANTS,
  rollMysterySeed,
  TREE_MUTATIONS,
  TREE_SPECIES,
  TREE_WONDERS,
} from "./garden-pcg";

test("procedural tree generation is deterministic, bounded, and spans all species", () => {
  const a = generateProceduralTree(42);
  const b = generateProceduralTree(42);
  const c = generateProceduralTree(99991);

  expect(a).toEqual(b);
  expect(a.branches[0].w0).toBeGreaterThanOrEqual(11);
  expect(a.branches.length).toBeGreaterThanOrEqual(45);
  expect(a.branches.some((seg) => seg.depth === 4)).toBe(true);
  expect(a.leaves.length).toBeGreaterThanOrEqual(160);
  expect(c.branches).not.toEqual(a.branches);

  expect(growthStageLabel(0, false, false).en).toBe("Seed");
  expect(growthStageLabel(0.1, true, false).en).toBe("Sprout");
  expect(growthStageLabel(0.25, true, false).en).toBe("Sapling");
  expect(growthStageLabel(0.5, true, false).en).toBe("Branching");
  expect(growthStageLabel(0.75, true, false).en).toBe("Lush");
  expect(growthStageLabel(0.95, true, false).en).toBe("Mature");
  expect(growthStageLabel(0, false, true).en).toBe("Mature");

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
    for (const leaf of tree.leaves) {
      expect(Number.isFinite(leaf.x) && Number.isFinite(leaf.y)).toBe(true);
      expect(leaf.appearM).toBeGreaterThanOrEqual(0);
      expect(leaf.appearM).toBeLessThanOrEqual(1);
    }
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
  expect(meadow.clouds.length).toBe(3);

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
  expect(noon.y).toBeCloseTo(46, 4);
  expect(noon.daylight).toBe(1);
  expect(noon.starAlpha).toBe(0);

  const dusk = computeCelestial(18);
  expect(dusk.kind).toBe("moon");
  expect(dusk.x).toBeCloseTo(42, 4);
  expect(dusk.twilight).toBeCloseTo(1, 4);

  const midnight = computeCelestial(0);
  expect(midnight.kind).toBe("moon");
  expect(midnight.x).toBeCloseTo(175, 4);
  expect(midnight.y).toBeCloseTo(48, 4);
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
  const avgGrowth = growthDurations.reduce((acc, m) => acc + m, 0) / growthDurations.length;
  expect(avgGrowth).toBe(AVERAGE_TREE_GROWTH_MINUTES);
  expect(new Set(growthDurations).size).toBe(TREE_SPECIES.length);
  expect(growthStageLabel(0.25, false, false).en).toBe("Sapling");

  const variantTotal = TREE_SPECIES.reduce((acc, s) => acc + getSpeciesVariants(s.id).length, 0);
  expect(variantTotal).toBe(26);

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

  const willowShape = generateProceduralTree(100, { species: "willow" });
  const willowAvgRx = willowShape.leaves.reduce((acc, l) => acc + l.rx, 0) / willowShape.leaves.length;
  const willowAvgRy = willowShape.leaves.reduce((acc, l) => acc + l.ry, 0) / willowShape.leaves.length;
  expect(willowAvgRy).toBeGreaterThan(willowAvgRx * 1.8);

  const pineShape = generateProceduralTree(100, { species: "pine" });
  const pineAvgRx = pineShape.leaves.reduce((acc, l) => acc + l.rx, 0) / pineShape.leaves.length;
  const pineAvgRy = pineShape.leaves.reduce((acc, l) => acc + l.ry, 0) / pineShape.leaves.length;
  expect(pineAvgRx).toBeGreaterThan(pineAvgRy * 1.8);

  const pineLowTier = avgMetric("pine", (t) => Math.max(...t.branches.filter((s) => s.y0 > -45 && s.depth === 1).map((s) => Math.abs(s.x1))));
  const pineUpperTier = avgMetric("pine", (t) => Math.max(...t.branches.filter((s) => s.y0 <= -74 && s.depth >= 3).map((s) => Math.abs(s.x1))));
  expect(pineLowTier).toBeGreaterThan(pineUpperTier * 1.5);

  const intraSeeds = [101, 202, 303, 404, 505, 606, 707, 808];
  for (const sp of TREE_SPECIES) {
    const sampleTrees = intraSeeds.map((seed) => generateProceduralTree(seed, { species: sp.id }));
    const branchCounts = sampleTrees.map((t) => t.branches.length);
    const heights = sampleTrees.map((t) => Math.max(...t.branches.map((b) => -b.y1), ...t.leaves.map((l) => -l.y)));
    const widths = sampleTrees.map((t) => {
      const xs = [...t.branches.flatMap((b) => [b.x0, b.x1]), ...t.leaves.map((l) => l.x)];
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
      expect(mTree.branches.length, `${mut.id}:${sp.id} branches`).toBeGreaterThanOrEqual(35);
      expect(mTree.leaves.length, `${mut.id}:${sp.id} leaves`).toBeGreaterThanOrEqual(120);
      expect(mTree.branches.some((seg) => seg.depth === 4), `${mut.id}:${sp.id} depth 4`).toBe(true);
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

test("all leaves and adornments stay attached near generated branches", () => {
  const samplePoints = (branches: ReturnType<typeof generateProceduralTree>["branches"]) => {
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
      for (const leaf of tree.leaves) {
        expect(nearestDist(leaf.x, leaf.y, pts), `${sp.id}#${seed} leaf`).toBeLessThanOrEqual(10.5);
      }
      for (const ad of tree.adornments) {
        expect(nearestDist(ad.x, ad.y, pts), `${sp.id}#${seed} adornment`).toBeLessThanOrEqual(10.5);
      }
    }
  }

  for (const mut of TREE_MUTATIONS) {
    for (const sp of TREE_SPECIES) {
      const tree = generateProceduralTree(findSeedForMutation(mut.id, 1), { species: sp.id, mutation: mut.id });
      const pts = samplePoints(tree.branches);
      for (const leaf of tree.leaves) {
        expect(nearestDist(leaf.x, leaf.y, pts), `${mut.id}:${sp.id} leaf`).toBeLessThanOrEqual(10.5);
      }
      for (const ad of tree.adornments) {
        expect(nearestDist(ad.x, ad.y, pts), `${mut.id}:${sp.id} adornment`).toBeLessThanOrEqual(10.5);
      }
    }
  }
});

test("a Mystery Seed always grows an Epic or Mythic form in colors no other tree has", () => {
  const free = new Set(TREE_SPECIES.flatMap(({ id }) => getSpeciesVariants(id).map(({ name }) => name.en)));
  const rarities = new Set<string | null>();
  const names = new Set<string>();
  for (let n = 0; n < 200; n++) {
    const tree = generateProceduralTree(0xface0000 + n * 300, { species: TREE_SPECIES[n % TREE_SPECIES.length].id, variantIndex: 2, maxDepth: 2 });
    rarities.add(tree.mutationRarity);
    names.add(tree.variantName.en);
  }
  expect([...rarities].sort()).toEqual(["Epic", "Mythic"]);
  expect(names.size).toBe(TREE_SPECIES.length);
  expect([...names].filter((name) => free.has(name))).toEqual([]);
  expect(isMysterySeed(rollMysterySeed())).toBe(true);
  expect([1, 42, 0x7fffffff].filter(isMysterySeed)).toEqual([]); // Every other new seed is in this range.
});
