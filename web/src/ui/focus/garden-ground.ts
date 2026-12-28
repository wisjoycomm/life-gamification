import { lerpColor, tintTreeColor, WITHERED_COLORS } from "./garden-palette";
import { inRootClearing, meadowCarpet } from "./garden-flora";
import type { CelestialState } from "./garden-pcg";
import { HERO_X, HERO_Y, W, type Garden } from "./garden-scene";
import { drawGrassBladeCluster } from "./garden-shapes";
import type { SkyLight } from "./garden-sky";
import type { GrassClusterSpec } from "./grass-shader";

/** The meadow around the tree: soil, stones, flowers and grass. */
export function drawGround(garden: Garden, celestial: CelestialState, light: SkyLight, bottomFillColor: number) {
  const { meadowG, backGrassField, backGrassG, foregroundGrassG, frontGrassField, horizonMistG, midHillsG } = garden;
  const p = garden.palette;
  const withered = garden.state.withered;
  const fy = garden.cachedMeadow.farY;
  const biome = garden.state.biome ?? "hills";
  const { tint, mistCol, darkMist } = light;

  // Organic rolling meadow depth & soil grounding (replaces the old flat dark oval)
  const groundShade = biome === "beach"
    ? lerpColor(bottomFillColor, 0x9c8253, 0.22)
    : biome === "cliff"
      ? tint(p.pebble, 0.78)
      : tint(p.meadowShadow, 0.85);
  const groundGlow = biome === "beach"
    ? lerpColor(bottomFillColor, 0xfef3c7, 0.24)
    : tint(p.moundHighlight, 0.7);

  meadowG.rect(-140, 240, W + 280, 440).fill(bottomFillColor);

  // The ground grows darker toward the front, in soft washes without hard stripes.
  const depthAlpha = biome === "beach" || biome === "zen" ? 0.04 : 0.11;
  for (let i = 0; i < 8; i++) {
    const top = 196 + i * 9, bow = i % 2 ? -8 : 8;
    meadowG
      .moveTo(-140, top)
      .quadraticCurveTo(W * 0.3, top + bow, W * 0.5, top)
      .quadraticCurveTo(W * 0.75, top - bow, W + 140, top + 3)
      .lineTo(W + 140, 680)
      .lineTo(-140, 680)
      .closePath()
      .fill({ color: groundShade, alpha: depthAlpha });
  }
  // A sunlit clearing under the tree.
  if (!withered && biome !== "zen" && biome !== "beach") {
    for (const [rx, ry] of [[96, 17], [70, 13], [44, 8]] as const) {
      meadowG.ellipse(HERO_X, HERO_Y + 7, rx, ry).fill({ color: tint(0xe2dc7c, 0.9), alpha: 0.05 + celestial.daylight * 0.09 });
    }
  }
  meadowG.ellipse(HERO_X, HERO_Y + 2, 34, 8).fill({ color: groundGlow, alpha: 0.2 });

  // Scattered mossy stones & leafy foreground meadow clusters for grounded richness
  const stoneMeadowCol = tint(p.pebble, 0.76);
  const bushMeadowCol = tint(p.meadowShadow, 0.86);
  for (const [mx, my, rx, ry] of [
    [-42, 224, 5.5, 2.6],
    [44, 214, 4.4, 2.1],
    [296, 218, 5.2, 2.5],
    [388, 242, 6.2, 2.8],
    [102, 266, 3.8, 1.8],
    [248, 282, 4.2, 2.0],
  ] as const) {
    meadowG
      .ellipse(mx, my + 0.8, rx * 1.35, ry * 1.15).fill({ color: bushMeadowCol, alpha: 0.34 })
      .ellipse(mx, my, rx, ry).fill({ color: stoneMeadowCol, alpha: 0.84 });
  }

  // Flowers grow in drifts of one color.
  const accentFlower = garden.state.target === "PROF" ? p.blossomProf : p.blossomInt;
  const petals = [p.flower, accentFlower, p.sakuraMid, 0xc9b6ee];
  const carpet = meadowCarpet(garden.state.seed, biome, !withered && garden.state.lush);

  const toneColors = withered
    ? [0, 1, 2].map(() => [WITHERED_COLORS.leafDark, WITHERED_COLORS.leaf, WITHERED_COLORS.leaf] as const)
    : p.blades.map(([base, mid, top]) => [tint(base, 0.85), tint(mid, 0.85), tint(top, 0.85)] as const);
  const backClusters: GrassClusterSpec[] = [];
  const frontClusters: GrassClusterSpec[] = [];

  // The seed's own few tufts keep swaying even where there is no grass shader.
  garden.grassGraphics.forEach((g, idx) => {
    const tuft = garden.cachedMeadow.grass[idx];
    g.clear();
    if (!tuft || inRootClearing(tuft.x, tuft.y) || backGrassField || biome === "beach" || biome === "zen") return;
    drawGrassBladeCluster(g, 0, 0, tuft.s * 0.92, tuft.lean, 3, ...toneColors[1], 0.9);
    g.position.set(tuft.x, tuft.y);
  });

  backGrassG.clear();
  foregroundGrassG.clear();
  carpet.tufts.forEach(({ x, y, scale, lean, blades, tone }, i) => {
    const behind = y < HERO_Y + 3;
    const field = behind ? backGrassField : frontGrassField;
    const [baseColor, midColor, tipColor] = toneColors[tone];
    if (field) {
      (behind ? backClusters : frontClusters).push({ x, y, scale, lean, bladeCount: blades, baseColor, midColor, tipColor, rootShadowColor: groundShade, alpha: 0.95 });
    } else if (i % 3 === 0) {
      // Without the shader every clump is drawn by hand, so there are fewer of them.
      drawGrassBladeCluster(behind ? backGrassG : foregroundGrassG, x, y, scale, lean, 3, baseColor, midColor, tipColor, 0.92);
    }
  });

  if (!withered) {
    for (const { x, y, r, kind } of carpet.flowers) {
      const layer = y < HERO_Y + 3 ? backGrassG : foregroundGrassG;
      const color = tint(petals[kind], 0.55), top = y - 4 - r * 2;
      layer.moveTo(x, y).quadraticCurveTo(x + 1.2, y - r * 2, x, top).stroke({ color: toneColors[0][1], width: 0.8, alpha: 0.9 });
      for (let petal = 0; petal < 5; petal++) {
        const a = (petal * Math.PI * 2) / 5 + x;
        layer.circle(x + Math.cos(a) * r * 0.85, top + Math.sin(a) * r * 0.6, r * 0.72).fill({ color, alpha: 0.95 });
      }
      layer.circle(x, top, r * 0.45).fill(kind === 1 ? p.moundHighlight : 0xf2b134);
    }
  }

  backGrassField?.rebuild(backClusters);
  frontGrassField?.rebuild(frontClusters);

  // Soft feathered aerial-perspective valley mist between distant ridge and midground hills (no straight rect seams)
  const valleyMistCol = lerpColor(garden.currentHorizonColor, mistCol, 0.35);
  horizonMistG
    .ellipse(W * 0.14, fy + 10, 145, 19)
    .fill({ color: valleyMistCol, alpha: p.night ? 0.12 : 0.16 })
    .ellipse(W * 0.52, fy + 13, 185, 22)
    .fill({ color: valleyMistCol, alpha: p.night ? 0.14 : 0.18 })
    .ellipse(W * 0.88, fy + 10, 145, 18)
    .fill({ color: valleyMistCol, alpha: p.night ? 0.12 : 0.16 });

  // Soft inverted sky/tree reflection shimmer for water biomes
  if (biome === "lake" || biome === "beach") {
    const reflTint = tintTreeColor(garden.cachedTree.colors.foliage[0], (1 - celestial.daylight) * 0.35, darkMist * 0.1);
    midHillsG
      .ellipse(HERO_X + 2, fy + 26, 26, 5.5)
      .fill({ color: reflTint, alpha: 0.14 })
      .ellipse(HERO_X - 4, fy + 33, 18, 3.2)
      .fill({ color: reflTint, alpha: 0.10 });
  }
}
