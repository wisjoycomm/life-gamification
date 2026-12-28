import { clamp, lerpColor, tintTreeColor, WITHERED_COLORS } from "./garden-palette";
import { mulberry32, sampleMeadowY, type CelestialState } from "./garden-pcg";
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

  // Gentle rolling ground bands & sun-dappled meadow washes (no hard horizontal stripe strokes)
  const contourBands = [
    [206, 8, groundShade, 0.12],
    [234, -9, groundGlow, 0.10],
    [268, 10, groundShade, 0.14],
    [312, -8, groundShade, 0.18],
    [358, 9, groundGlow, 0.08],
  ] as const;
  for (const [cyBand, curveBow, colBand, aBand] of contourBands) {
    meadowG
      .moveTo(-140, cyBand)
      .quadraticCurveTo(W * 0.5, cyBand + curveBow, W + 140, cyBand - curveBow * 0.4)
      .lineTo(W + 140, cyBand + 42)
      .lineTo(-140, cyBand + 42)
      .closePath()
      .fill({ color: colBand, alpha: aBand });
  }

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

  const accentFlower = garden.state.target === "PROF" ? p.blossomProf : p.blossomInt;
  if (!withered) {
    for (const f of garden.cachedMeadow.flowers) {
      meadowG
        .circle(f.x, f.y, 2.2 * f.s)
        .fill(f.kind === 0 ? p.flower : accentFlower)
        .circle(f.x, f.y, 0.9 * f.s)
        .fill(p.moundHighlight);
    }
  }

  const grassBaseCol = withered ? WITHERED_COLORS.leafDark : tint(p.grass, 0.85);
  const grassMidCol = withered ? WITHERED_COLORS.leaf : tint(p.foliageMid, 0.85);
  const grassTipCol = withered ? WITHERED_COLORS.leaf : tint(p.foliageLight, 0.85);

  // Back meadow tufts & core meadow tufts (rendered via pinned-root vertex shader when active)
  const backClusters: GrassClusterSpec[] = [];
  const frontClusters: GrassClusterSpec[] = [];
  const inRootClearing = (x: number, y: number): boolean => {
    const dx = (x - HERO_X) / 36;
    const dy = (y - (HERO_Y + 4)) / 15.5;
    return dx * dx + dy * dy < 1;
  };

  garden.grassGraphics.forEach((g, idx) => {
    const tuft = garden.cachedMeadow.grass[idx];
    g.clear();
    if (!tuft || inRootClearing(tuft.x, tuft.y)) return;
    if (backGrassField) {
      backClusters.push({
        x: tuft.x,
        y: tuft.y,
        scale: tuft.s * 0.92,
        lean: tuft.lean,
        bladeCount: 3,
        baseColor: grassBaseCol,
        midColor: grassMidCol,
        tipColor: grassTipCol,
        rootShadowColor: groundShade,
        alpha: 0.90,
      });
    } else {
      drawGrassBladeCluster(g, 0, 0, tuft.s * 0.92, tuft.lean, 3, grassBaseCol, grassMidCol, grassTipCol, 0.90);
      g.position.set(tuft.x, tuft.y);
    }
  });

  backGrassG.clear();
  foregroundGrassG.clear();
  const fieldRng = mulberry32(((garden.state.seed ^ 0x6c078965) >>> 0) || 1);
  const isZenOrBeach = biome === "beach" || biome === "zen";

  // Back meadow tufts behind the hero tree (-75..425)
  const backCount = isZenOrBeach ? 18 : 34;
  for (let i = 0; i < backCount; i++) {
    const gx = -75 + (i / Math.max(1, backCount - 1)) * (W + 150) + (fieldRng() - 0.5) * 14;
    const baseY = biome === "beach" || biome === "cliff" ? 174 : sampleMeadowY(clamp(gx, 0, W));
    const gy = baseY + 2 + fieldRng() * 9;
    if (inRootClearing(gx, gy)) continue;
    const sc = 0.68 + fieldRng() * 0.28;
    const lean = (fieldRng() - 0.35) * 0.35;
    const blades = isZenOrBeach ? 3 : 4;
    if (backGrassField) {
      backClusters.push({
        x: gx,
        y: gy,
        scale: sc,
        lean,
        bladeCount: blades,
        baseColor: grassBaseCol,
        midColor: grassMidCol,
        tipColor: grassTipCol,
        rootShadowColor: groundShade,
        alpha: 0.78,
      });
    } else {
      drawGrassBladeCluster(backGrassG, gx, gy, sc, lean, blades, grassBaseCol, grassMidCol, grassTipCol, 0.78);
    }
  }

  // Outer meadow framing tufts well outside the root mound (leaving roots & soil clear)
  const outerRingOffsets = [-45, -38, 38, 46];
  for (const dx of outerRingOffsets) {
    const jitterX = dx + (fieldRng() - 0.5) * 2.5;
    const jitterY = HERO_Y + 5.5 + (fieldRng() - 0.5) * 2.4;
    const sc = 0.72 + fieldRng() * 0.22;
    const lean = (dx >= 0 ? 0.16 : -0.12) + (fieldRng() - 0.5) * 0.15;
    const blades = isZenOrBeach ? 3 : 4;
    if (frontGrassField) {
      frontClusters.push({
        x: HERO_X + jitterX,
        y: jitterY,
        scale: sc,
        lean,
        bladeCount: blades,
        baseColor: grassBaseCol,
        midColor: grassMidCol,
        tipColor: grassTipCol,
        rootShadowColor: groundShade,
        alpha: 0.88,
      });
    } else {
      drawGrassBladeCluster(
        foregroundGrassG,
        HERO_X + jitterX,
        jitterY,
        sc,
        lean,
        blades,
        grassBaseCol,
        grassMidCol,
        grassTipCol,
        0.88,
      );
    }
  }

  // Rich perspective-scaled foreground grass & wildflowers across y = 186..401 (eliminates blank middle & tall portrait gaps!)
  const fgCount = isZenOrBeach ? 40 : 96;
  for (let i = 0; i < fgCount; i++) {
    const depthT = Math.pow(fieldRng(), 0.85);
    const gy = 186 + depthT * 215;
    const gx = -95 + fieldRng() * (W + 190);
    if (inRootClearing(gx, gy)) continue;
    const perspectiveScale = 0.74 + depthT * 0.82;
    const blades = isZenOrBeach ? 3 : (depthT > 0.5 ? 5 : 4);
    const lean = 0.08 + (fieldRng() - 0.4) * 0.35;
    const clusterAlpha = 0.84 + depthT * 0.12;
    if (frontGrassField) {
      frontClusters.push({
        x: gx,
        y: gy,
        scale: perspectiveScale,
        lean,
        bladeCount: blades,
        baseColor: grassBaseCol,
        midColor: grassMidCol,
        tipColor: grassTipCol,
        rootShadowColor: groundShade,
        alpha: clusterAlpha,
      });
    } else {
      drawGrassBladeCluster(
        foregroundGrassG,
        gx,
        gy,
        perspectiveScale,
        lean,
        blades,
        grassBaseCol,
        grassMidCol,
        grassTipCol,
        clusterAlpha,
      );
    }

    // Occasional tiny wildflowers & clover blossoms across the sunlit foreground meadow
    if (!withered && !isZenOrBeach && fieldRng() < 0.28) {
      const fx = gx + (fieldRng() - 0.5) * 9 * perspectiveScale;
      const fyFlower = gy - (3.5 + fieldRng() * 4.5) * perspectiveScale;
      const fr = (1.6 + fieldRng() * 1.1) * perspectiveScale;
      const petalCol = fieldRng() < 0.62 ? p.flower : accentFlower;
      foregroundGrassG
        .circle(fx, fyFlower, fr)
        .fill({ color: petalCol, alpha: 0.94 })
        .circle(fx, fyFlower, fr * 0.42)
        .fill({ color: p.moundHighlight, alpha: 0.96 });
    }
  }

  // A strong body shows as a thicker meadow with taller grass and more flowers. It is drawn after the
  // rest, so that the grass that was there stays where it was.
  if (!withered && garden.state.lush) {
    const freshTip = lerpColor(grassTipCol, 0xbef264, 0.35);
    for (let i = 0; i < fgCount * 1.2; i++) {
      // Most of it near the tree: the small picture ends soon below it.
      const depthT = fieldRng() ** 2, gx = -95 + fieldRng() * (W + 190), gy = 180 + depthT * 215;
      if (inRootClearing(gx, gy)) continue;
      const scale = 1.05 + depthT, lean = 0.08 + (fieldRng() - 0.4) * 0.35;
      if (frontGrassField) {
        frontClusters.push({ x: gx, y: gy, scale, lean, bladeCount: 5, baseColor: grassBaseCol, midColor: grassMidCol, tipColor: freshTip, rootShadowColor: groundShade, alpha: 0.95 });
      } else {
        drawGrassBladeCluster(foregroundGrassG, gx, gy, scale, lean, 5, grassBaseCol, grassMidCol, freshTip, 0.95);
      }
      if (fieldRng() < 0.3) {
        const fr = 2 * scale;
        foregroundGrassG
          .circle(gx + 5, gy - 7 * scale, fr).fill({ color: fieldRng() < 0.6 ? p.flower : accentFlower, alpha: 0.95 })
          .circle(gx + 5, gy - 7 * scale, fr * 0.42).fill({ color: p.moundHighlight, alpha: 0.96 });
      }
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
