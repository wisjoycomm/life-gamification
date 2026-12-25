import { lerpColor, tintTreeColor } from "./garden-palette";
import { generateForestSlots, generateProceduralTree, MAX_FOREST_TREES, type CelestialState } from "./garden-pcg";
import type { Garden } from "./garden-scene";
import { drawBranchBasePass, drawBranchDetailPass, drawFlower, drawFruit, drawRotatedDab } from "./garden-shapes";

/** The trees of earlier sessions, small and far away. */
export function rebuildCompanions(garden: Garden, celestial: CelestialState) {
  const { Container, Graphics } = garden.pixi;
  const { companionsLayer, farForestG } = garden;

  for (const c of garden.companions) c.root.destroy({ children: true });
  garden.companions = [];
  companionsLayer.removeChildren();
  farForestG.clear();

  const p = garden.palette;
  const count = Math.min(Math.max(garden.state.grown, garden.state.grownSeeds.length), MAX_FOREST_TREES);
  if (count <= 0) return;

  const recentSeeds = garden.state.grownSeeds.slice(-count);
  const recentSpecies = garden.state.grownSpecies ? garden.state.grownSpecies.slice(-count) : [];
  const slotSeeds = Array.from({ length: count }, (_, i) => recentSeeds[i] ?? (i + 1) * 7919);
  const slots = generateForestSlots(count, slotSeeds, {
    farY: garden.cachedMeadow.farY,
    midY: garden.cachedMeadow.midY,
    biome: garden.state.biome ?? "hills",
  }).map((slot, i) => ({
    slot,
    compSeed: slotSeeds[i],
    compSpecies: recentSpecies[i],
    index: i,
  }));

  const nightShade = (1 - celestial.daylight) * 0.42;
  const mistShift = p.night ? celestial.daylight * 0.08 : 0;
  const mistTarget = p.daySky?.[2] ?? 0x8d97ab;
  const hazeBase = p.night
    ? celestial.daylight > 0.01
      ? lerpColor(p.farHill, mistTarget, celestial.daylight * 0.42)
      : p.farHill
    : nightShade > 0.01
      ? lerpColor(p.farHill, 0x1c2538, nightShade)
      : p.farHill;

  const farTrees = slots.filter((entry) => entry.slot.tier === "far").sort((a, b) => a.slot.y - b.slot.y);
  for (const { slot, compSeed, compSpecies } of farTrees) {
    const tree = generateProceduralTree(compSeed, { maxDepth: 2, scale: slot.scale, species: compSpecies });
    const trunkCol = tintTreeColor(tree.colors.bark[0], nightShade, mistShift, slot.fog, hazeBase);
    const shadowCol = tintTreeColor(tree.colors.bark[1], nightShade, mistShift, slot.fog, hazeBase);
    const hiCol = tintTreeColor(tree.colors.bark[2], nightShade, mistShift, slot.fog, hazeBase);

    farForestG
      .ellipse(slot.x, slot.y + 0.5, 18 * slot.scale, 4.5 * slot.scale)
      .fill({ color: tintTreeColor(p.farHill, nightShade, mistShift, slot.fog * 0.5, hazeBase), alpha: 0.42 });

    for (const seg of tree.branches) {
      drawBranchBasePass(
        farForestG,
        {
          ...seg,
          x0: slot.x + seg.x0,
          y0: slot.y + seg.y0,
          cx: slot.x + seg.cx,
          cy: slot.y + seg.cy,
          x1: slot.x + seg.x1,
          y1: slot.y + seg.y1,
        },
        1,
        trunkCol,
      );
    }
    for (const seg of tree.branches) {
      drawBranchDetailPass(
        farForestG,
        {
          ...seg,
          x0: slot.x + seg.x0,
          y0: slot.y + seg.y0,
          cx: slot.x + seg.cx,
          cy: slot.y + seg.cy,
          x1: slot.x + seg.x1,
          y1: slot.y + seg.y1,
        },
        1,
        shadowCol,
        hiCol,
        false,
      );
    }
    for (const leaf of tree.leaves) {
      const base = leaf.blossom ? tree.colors.adornmentPrimary : lerpColor(tree.colors.foliage[leaf.shade], p.foliageMid, 0.18);
      drawRotatedDab(
        farForestG,
        slot.x + leaf.x,
        slot.y + leaf.y,
        leaf.rx,
        leaf.ry,
        leaf.rot,
        tintTreeColor(base, nightShade, mistShift, slot.fog, hazeBase),
        0.92,
      );
    }
  }

  const nearTrees = slots.filter((entry) => entry.slot.tier === "near").sort((a, b) => a.slot.y - b.slot.y);
  for (const { slot, compSeed, compSpecies, index } of nearTrees) {
    const tree = generateProceduralTree(compSeed, { maxDepth: 2, scale: slot.scale, species: compSpecies });
    const root = new Container();
    root.position.set(slot.x, slot.y);

    const g = new Graphics();
    g.ellipse(0, 1, 26 * slot.scale, 7 * slot.scale).fill({
      color: tintTreeColor(p.meadowShadow, nightShade, mistShift, slot.fog, hazeBase),
      alpha: 0.45,
    });
    const trunkCol = tintTreeColor(tree.colors.bark[0], nightShade, mistShift, slot.fog, hazeBase);
    const shadowCol = tintTreeColor(tree.colors.bark[1], nightShade, mistShift, slot.fog, hazeBase);
    const hiCol = tintTreeColor(tree.colors.bark[2], nightShade, mistShift, slot.fog, hazeBase);
    for (const seg of tree.branches) {
      drawBranchBasePass(g, seg, 1, trunkCol);
    }
    for (const seg of tree.branches) {
      drawBranchDetailPass(g, seg, 1, shadowCol, hiCol, false);
    }
    for (const root of tree.aerialRoots) {
      g.moveTo(root.x, root.y)
        .quadraticCurveTo(root.x + 1, root.y + root.len * 0.55, root.x, root.y + root.len)
        .stroke({ color: shadowCol, width: Math.max(0.8, 1.3 * slot.scale), cap: "round", alpha: 0.72 });
    }

    const crownG = new Graphics();
    for (const leaf of tree.leaves) {
      const base = leaf.blossom ? tree.colors.adornmentPrimary : lerpColor(tree.colors.foliage[leaf.shade], p.foliageMid, 0.18);
      drawRotatedDab(
        crownG,
        leaf.x,
        leaf.y,
        leaf.rx,
        leaf.ry,
        leaf.rot,
        tintTreeColor(base, nightShade, mistShift, slot.fog, hazeBase),
        leaf.blossom ? 0.92 : 0.96,
      );
    }

    for (const ad of tree.adornments) {
      const colA = tintTreeColor(ad.color, nightShade, mistShift, slot.fog, hazeBase);
      const colB = tintTreeColor(ad.secondary, nightShade, mistShift, slot.fog, hazeBase);
      const colC = tintTreeColor(ad.center, nightShade, mistShift, slot.fog, hazeBase);
      if (ad.kind === "flower") {
        drawFlower(crownG, ad.x, ad.y, ad.r, ad.rot, colA, colB, colC, 0.95);
      } else {
        drawFruit(crownG, ad.x, ad.y, ad.r, colA, colB, colC, 0.96);
      }
    }
    for (const orb of tree.glowOrbs) {
      const col = tintTreeColor(orb.color, nightShade, mistShift, slot.fog, hazeBase);
      if (orb.stemLen && orb.stemLen > 0) {
        crownG.moveTo(orb.x, orb.y - orb.stemLen)
          .lineTo(orb.x, orb.y)
          .stroke({ color: hiCol, width: 0.75, alpha: 0.65 });
      }
      crownG.circle(orb.x, orb.y, orb.r * 2.1).fill({ color: col, alpha: 0.22 })
        .circle(orb.x, orb.y, orb.r * 1.1).fill({ color: col, alpha: 0.62 })
        .circle(orb.x, orb.y, Math.max(0.9, orb.r * 0.55)).fill({ color: 0xfffbeb, alpha: 0.92 });
    }

    root.addChild(g, crownG);
    companionsLayer.addChild(root);
    garden.companions.push({ root, swayOffset: index * 1.4, swayAmp: 0.022 + (index % 2) * 0.01 });
  }
}
