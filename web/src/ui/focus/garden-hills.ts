import { clamp, lerpColor } from "./garden-palette";
import { drawBeach, drawCliff, drawLake, drawZen } from "./garden-biomes";
import { grassySlope, hazeUnder, meadowColor, range, roundHill, slopes, treeline, type Line } from "./garden-land";
import { getHillCurves, mulberry32, sampleFarHillY, sampleMidHillY, type CelestialState, type GardenBiome } from "./garden-pcg";
import { HERO_X, HERO_Y, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";

/** Where the small cairns of the SOUL goals stand on the near range, the first ones beside the crown. */
const MILESTONE_X = [56, 296, 26, 326, 92, 262, 122] as const;

/** A goal of SOUL far away: a cairn with a pennant. A reached one glows. */
function drawMilestones(garden: Garden, yAt: (x: number) => number, light: SkyLight) {
  const { farHillsG } = garden;
  const { reached = 0, open = 0 } = garden.state.milestones ?? {};
  const stone = light.tint(0x6d7f78, 0.7);
  MILESTONE_X.slice(0, reached + open).forEach((x, i) => {
    const y = yAt(x) + 1, done = i < reached;
    if (done) farHillsG.circle(x, y - 10, 8).fill({ color: 0xfde68a, alpha: 0.28 }).circle(x, y - 10, 4).fill({ color: 0xfde68a, alpha: 0.45 });
    farHillsG
      .ellipse(x, y, 4.2, 2).ellipse(x, y - 2.4, 3, 1.6).fill(stone)
      .rect(x - 0.5, y - 14, 1, 12).fill(stone)
      .poly([x + 0.5, y - 14, x + 8, y - 11.6, x + 0.5, y - 9.4]).fill(done ? 0xd9822b : light.tint(0xf4ecd8, 0.5));
  });
}

function drawRollingHills(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG } = garden;
  const p = garden.palette;
  const fy = garden.cachedMeadow.farY;
  const curves = getHillCurves(garden.cachedMeadow.farY, garden.cachedMeadow.midY);
  const { tint } = light;

  farHillsG
    .moveTo(curves.far.left.x0, 240)
    .lineTo(curves.far.left.x0, curves.far.left.y0)
    .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
    .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
    .lineTo(curves.far.right.x1, 240)
    .closePath()
    .fill(tint(p.farHill))
    .moveTo(curves.far.left.x0, curves.far.left.y0)
    .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
    .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
    .stroke({ color: tint(p.farTree), width: 1.1, alpha: p.night ? 0.65 : 0.45 });

  const sun = celestial.x < HERO_X ? -1 : 1, daylit = 0.35 + celestial.daylight * 0.65;
  const farLine: Line = (x) => sampleFarHillY(clamp(x, 0, W), fy);
  const forestRng = mulberry32(((garden.state.seed ^ 0x45d9f3b) >>> 0) || 1);
  const ridgeCol = tint(p.farTree);
  const ridgeDark = lerpColor(ridgeCol, tint(p.farHill), 0.32);
  // A far wood along the ridge, in two rows, and haze in the valley under it.
  treeline(farHillsG, forestRng, { from: -190, to: W + 190, step: 5, size: 11, yAt: farLine, colors: [lerpColor(ridgeCol, garden.currentHorizonColor, 0.4), lerpColor(ridgeDark, garden.currentHorizonColor, 0.4)], sun, alpha: 0.8 });
  range(farHillsG, farLine, tint(p.farHill), 0.9, 2, 182);
  treeline(farHillsG, forestRng, { from: -190, to: W + 190, step: 6, size: 9, yAt: (x) => farLine(x) + 4, colors: [ridgeCol, ridgeDark], lit: lerpColor(ridgeCol, garden.currentHorizonColor, 0.6), sun, alpha: 0.86 });
  hazeUnder(farHillsG, farLine, garden.currentHorizonColor, 0.06, 6, 3, 182);

  // Tiny distant hillside cottage silhouette perched gracefully on left meadow ridge
  const cotX = 52;
  const cotY = sampleFarHillY(cotX, fy) - 1;
  const wallC = tint(p.farTree, 0.85);
  farHillsG
    .rect(cotX - 5.5, cotY - 5, 11, 6.2).fill({ color: wallC, alpha: 0.9 })
    .poly([cotX - 7, cotY - 5, cotX, cotY - 10.5, cotX + 7, cotY - 5]).fill({ color: lerpColor(wallC, 0x3b2f2f, 0.35), alpha: 0.92 })
    .rect(cotX + 2.2, cotY - 10.2, 2.2, 4.2).fill({ color: wallC, alpha: 0.9 })
    .circle(cotX - 1.4, cotY - 2.3, 1.25).fill({ color: 0xfef08a, alpha: 0.65 + (1 - celestial.daylight) * 0.32 })
    .circle(cotX - 1.4, cotY - 2.3, 4.2).fill({ color: 0xfde68a, alpha: 0.14 + (1 - celestial.daylight) * 0.22 });

  midHillsG
    .moveTo(curves.mid.left.x0, 240)
    .lineTo(curves.mid.left.x0, curves.mid.left.y0)
    .quadraticCurveTo(curves.mid.left.cx, curves.mid.left.cy, curves.mid.left.x1, curves.mid.left.y1)
    .quadraticCurveTo(curves.mid.right.cx, curves.mid.right.cy, curves.mid.right.x1, curves.mid.right.y1)
    .lineTo(curves.mid.right.x1, 240)
    .closePath()
    .fill(tint(p.midHill));

  // Woods on both sides; the view behind the tree stays open.
  const midY = garden.cachedMeadow.midY;
  const midLine: Line = (x) => sampleMidHillY(clamp(x, 0, W), midY);
  const woodCols = [tint(0x44724f), tint(0x5b8348)] as const, woodLit = tint(0xa9bf63);
  roundHill(midHillsG, midLine, tint(0xd9dc84), tint(p.meadowShadow), daylit);
  grassySlope(midHillsG, forestRng, midLine, tint(0xb9c766), tint(p.meadowShadow));
  for (const [from, to] of [[-150, 92], [262, W + 150]] as const) {
    treeline(midHillsG, forestRng, { from, to, step: 13, size: 14, yAt: (x) => midLine(x) - 1, colors: [lerpColor(woodCols[0], garden.currentHorizonColor, 0.25), lerpColor(woodCols[1], garden.currentHorizonColor, 0.25)], sun, alpha: 0.95 });
    treeline(midHillsG, forestRng, { from, to, step: 11, size: 19, yAt: (x) => midLine(x) + 4, colors: woodCols, lit: woodLit, sun, alpha: 0.98 });
  }

  // Soft layered midground shrub groves & mossy boulders on both flanks
  const midSlopeCol = tint(p.meadowShadow, 0.88);
  const shrubCol = tint(p.grass, 0.72);
  const rockCol = tint(p.pebble, 0.8);
  const fenceCol = tint(p.mound, 0.82);
  for (const [sx, sy, sr] of [[28, 166, 7.5], [40, 169, 5.5], [312, 164, 8], [326, 167, 6], [-24, 170, 9], [374, 168, 8.5]] as const) {
    midHillsG
      .ellipse(sx, sy, sr * 1.45, sr * 0.72).fill({ color: midSlopeCol, alpha: 0.72 })
      .ellipse(sx - sr * 0.35, sy - sr * 0.28, sr * 0.85, sr * 0.56).fill({ color: shrubCol, alpha: 0.68 });
  }
  // Gentle winding hillside footpath & rustic wooden fence posts curving behind the tree meadow
  midHillsG
    .moveTo(cotX + 3, 152)
    .quadraticCurveTo(84, 164, 118, 178)
    .stroke({ color: tint(p.moundHighlight, 0.65), width: 2.8, cap: "round", alpha: 0.32 });
  for (const fx of [246, 258, 270, 282]) {
    const fyPost = 166 + ((fx - 246) * 0.08);
    midHillsG.rect(fx, fyPost - 5.5, 1.5, 5.8).fill({ color: fenceCol, alpha: 0.72 });
  }
  midHillsG
    .moveTo(245, 163).lineTo(284, 165.8).stroke({ color: fenceCol, width: 0.9, alpha: 0.65 })
    .ellipse(98, 172, 5.2, 2.8).fill({ color: rockCol, alpha: 0.85 })
    .ellipse(104, 173.5, 3.2, 1.9).fill({ color: rockCol, alpha: 0.8 })
    .ellipse(254, 174, 4.4, 2.3).fill({ color: rockCol, alpha: 0.82 });

  meadowG
    .moveTo(curves.meadow.left.x0, 250)
    .lineTo(curves.meadow.left.x0, curves.meadow.left.y0)
    .quadraticCurveTo(curves.meadow.left.cx, curves.meadow.left.cy, curves.meadow.left.x1, curves.meadow.left.y1)
    .quadraticCurveTo(curves.meadow.right.cx, curves.meadow.right.cy, curves.meadow.right.x1, curves.meadow.right.y1)
    .lineTo(curves.meadow.right.x1, 250)
    .closePath()
    .fill(meadowColor(garden, light));
  return meadowColor(garden, light);
}

const biomes: Record<GardenBiome, typeof drawRollingHills> = { hills: drawRollingHills, lake: drawLake, zen: drawZen, cliff: drawCliff, beach: drawBeach };

/** The land behind the tree. Returns the color of the ground in front. */
export function drawHills(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, horizonMistG, midHillsG, meadowG, waterFxG } = garden;
  const p = garden.palette;
  const { tint } = light;
  const fy = garden.cachedMeadow.farY;
  const biome = garden.state.biome ?? "hills";

  farHillsG.clear();
  horizonMistG.clear();
  midHillsG.clear();
  meadowG.clear();
  waterFxG.clear();

  // Three mountain ranges, the farthest almost lost in the sky. One side of each lies in the sun.
  const farthest: Line = (x) => fy - 50 - 13 * Math.sin(x * 0.017 + 0.6) - 8 * Math.abs(Math.sin(x * 0.036 + 1.2)) - 2 * Math.sin(x * 0.13);
  const farRange: Line = (x) => fy - 36 - 12 * Math.sin(x * 0.022 + 2.4) - 7 * Math.abs(Math.sin(x * 0.046 + 0.4)) - 2.4 * Math.sin(x * 0.15) - 0.9 * Math.sin(x * 0.37);
  const nearRange: Line = (x) => fy - 17 - 9 * Math.sin(x * 0.031 + 0.7) - 5 * Math.sin(x * 0.083 + 2.1) - 1.5 * Math.sin(x * 0.21) - 0.6 * Math.sin(x * 0.47);
  const faint = biome === "beach" ? 0.5 : 1, haze = garden.currentHorizonColor, sun = celestial.x < HERO_X ? -1 : 1;
  const bluish = lerpColor(tint(0x7fa0b4, 0.8), garden.currentSkyStops[1], 0.25), rangeCol = tint(p.farHill, 0.85);
  const sunny = lerpColor(garden.currentHaloColor, haze, 0.4), shaded = lerpColor(bluish, tint(0x4b6480), 0.45);
  for (const [line, color, light, dark, deep, mist] of [
    [farthest, lerpColor(bluish, haze, 0.62), 0.3, 0.16, 26, 0.1],
    [farRange, lerpColor(bluish, haze, 0.4), 0.34, 0.24, 26, 0.12],
    [nearRange, lerpColor(rangeCol, haze, 0.2), 0.26, 0.24, 18, 0.1],
  ] as const) {
    // Hills stand in front of the mountains, but at the sea only the water does.
    const floor = biome === "beach" || biome === "cliff" ? 175 : fy + 26;
    range(farHillsG, line, color, faint, 0, floor);
    // Uphill to the right means that the slope looks to the left.
    slopes(farHillsG, line, sun, sunny, light * faint * (0.25 + 0.75 * celestial.daylight), deep);
    slopes(farHillsG, line, -sun, shaded, dark * faint, deep);
    hazeUnder(farHillsG, line, haze, mist, 12, 4, floor);
  }
  drawMilestones(garden, nearRange, light);
  return biomes[biome](garden, celestial, light);
}
