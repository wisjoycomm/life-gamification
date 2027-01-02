import { drawBeach, drawCliff, drawLake, drawZen, randomOf, stoneColors } from "./garden-biomes";
import { boulder, grassySlope, hazeUnder, homestead, inBloom, meadowColor, range, roundHill, slopes, snowCaps, treeline, woodColors } from "./garden-land";
import { softGlow } from "./garden-shapes";
import { lerpColor } from "./garden-palette";
import type { CelestialState, GardenBiome } from "./garden-pcg";
import { hillPlan, homeScene, viewOf, type Line } from "./garden-place";
import { desertRidge, drawDesert } from "./garden-desert";
import { drawBay, drawTerraces } from "./garden-premium-places";
import { drawView } from "./garden-views";
import { HERO_X, placeOf, W, type Garden } from "./garden-scene";
import { starFalls } from "./garden-reactions";
import type { SkyLight } from "./garden-sky";

/** In front of a young tree the camera is so near that the flags would stand outside the picture. They move closer then, in a few steps. */
export function flagSpread({ viewW, scene, farHillsG, state }: Garden) {
  if (!state.milestones?.reached && !state.milestones?.open) return 1;
  const half = viewW / 2 / scene.scale.x / farHillsG.scale.x;
  return Math.round(Math.min(1, half * 0.8 / (HERO_X - MILESTONE_X[0])) * 10) / 10;
}

/** Where the small cairns of the SOUL goals stand on the near range, the first ones beside the crown. */
const MILESTONE_X = [56, 296, 26, 326, 92, 262, 122] as const;

/** A goal of SOUL far away: a cairn with a pennant. A reached one glows. */
function drawMilestones(garden: Garden, yAt: (x: number) => number, light: SkyLight) {
  const { farHillsG } = garden;
  const { reached = 0, open = 0 } = garden.state.milestones ?? {};
  const stone = light.tint(0x6d7f78, 0.7);
  garden.flag = null;
  const spread = flagSpread(garden);
  MILESTONE_X.slice(0, reached + open).map((x) => HERO_X + (x - HERO_X) * spread).forEach((x, i) => {
    const y = yAt(x) + 1, done = i < reached;
    garden.flag = { x, y: y - 12 };
    if (i === reached + open - 1 && starFalls(garden)) return; // The star brings it.
    if (done) softGlow(farHillsG, x, y - 10, 11, 0xfde68a, 0.5);
    farHillsG
      .ellipse(x, y, 4.2, 2).ellipse(x, y - 2.4, 3, 1.6).fill(stone)
      .rect(x - 0.5, y - 14, 1, 12).fill(stone)
      .poly([x + 0.5, y - 14, x + 8, y - 11.6, x + 0.5, y - 9.4]).fill(done ? 0xd9822b : light.tint(0xf4ecd8, 0.5));
  });
}

function drawRollingHills(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG, shape, palette: p, cachedMeadow: { farY: fy, midY }, currentHorizonColor: haze } = garden;
  const { tint } = light, { home, house: kind, brook, choices: { at } } = hillPlan(shape.land), m = shape.mirror;

  const sun = celestial.x < HERO_X ? -1 : 1, daylit = 0.35 + celestial.daylight * 0.65;
  const farLine: Line = (x) => shape.farHill(x, fy), midLine: Line = (x) => shape.midHill(x, midY);
  const forestRng = randomOf(garden, 0x45d9f3b), [deep, fresh, sunny] = woodColors(garden);
  const ridgeCol = lerpColor(tint(p.farTree), tint(deep), shape.woods ? 0.3 : 0), ridgeDark = lerpColor(ridgeCol, tint(p.farHill), 0.32);
  range(farHillsG, farLine, tint(p.farHill), 1, 0, 200);
  // A far wood along the ridge, in two rows, and haze in the valley under it.
  treeline(farHillsG, forestRng, { from: -190, to: W + 190, step: 5, size: 11, yAt: farLine, colors: [lerpColor(ridgeCol, haze, 0.4), lerpColor(ridgeDark, haze, 0.4)], sun, alpha: 0.8 });
  range(farHillsG, farLine, tint(p.farHill), 0.9, 2, 182);
  treeline(farHillsG, forestRng, { from: -190, to: W + 190, step: 6, size: 9, yAt: (x) => farLine(x) + 4, colors: [ridgeCol, ridgeDark], lit: lerpColor(ridgeCol, haze, 0.6), sun, alpha: 0.86 });
  hazeUnder(farHillsG, farLine, haze, 0.06, 6, 3, 182);

  const homeX = m(home), homeY = farLine(homeX) + (shape.land ? 4 : -1), wall = tint(shape.land ? 0xcdbf9f : p.farTree, 0.85);
  homestead(farHillsG, kind, homeX, homeY, { wall: kind === 2 ? tint(0x9a9a92, 0.88) : wall, roof: lerpColor(shape.land ? tint(0x8a4f3c, 0.85) : wall, 0x3b2f2f, 0.35), lit: tint(0xf4ead2, 0.8), glow: 1 - celestial.daylight });

  range(midHillsG, midLine, tint(p.midHill), 1, 0, 240);
  roundHill(midHillsG, midLine, tint(0xd9dc84), tint(p.meadowShadow), daylit);
  grassySlope(midHillsG, forestRng, midLine, tint(0xb9c766), tint(p.meadowShadow));

  if (brook) {
    // A brook winds down the slope and gets wider toward the front.
    const from = m(at(0, 196, 244)), bend = at(0, 14, 30) * shape.side, sky = garden.currentSkyStops[2], left: number[] = [], right: number[] = [];
    const way = (t: number) => ({ x: from + Math.sin(t * 5.2) * bend * t + shape.side * t * 12, y: midLine(from) + 0.6 + t * (184 - midLine(from)), wide: 0.7 + t * t * 7 });
    garden.brook = way;
    for (let i = 0; i <= 26; i++) {
      const { x, y, wide } = way(i / 26);
      left.push(x - wide, y);
      right.unshift(x + wide, y);
    }
    midHillsG.poly([...left.map((v, i) => (i % 2 ? v : v - 1.1)), ...right.map((v, i) => (i % 2 ? v : v + 1.1))]).fill(tint(0x7f7a52, 0.85)).poly([...left, ...right]).fill(lerpColor(tint(0x5fa9bb, 0.8), sky, 0.4));
    for (let i = 4; i < 24; i += 3) midHillsG.ellipse((left[i * 2] + right[right.length - 2 - i * 2]) / 2, left[i * 2 + 1], 0.8 + i * 0.13, 0.3).fill({ color: 0xffffff, alpha: 0.2 + celestial.daylight * 0.35 });
  }

  // Woods on both sides; the view behind the tree stays open.
  const woodCols = [tint(deep), tint(fresh)] as const, woodLit = tint(sunny), firs = inBloom(garden) ? woodCols[0] : undefined;
  for (const [from, to] of [[-150, at(92, 66, 118)], [at(262, 234, 286), W + 150]] as const) {
    treeline(midHillsG, forestRng, { from, to, step: 13, size: 14, yAt: (x) => midLine(x) - 1, colors: [lerpColor(woodCols[0], haze, 0.25), lerpColor(woodCols[1], haze, 0.25)], firs, sun, alpha: 0.95 });
    treeline(midHillsG, forestRng, { from, to, step: 11, size: 19, yAt: (x) => midLine(x) + 4, colors: woodCols, lit: woodLit, firs, sun, alpha: 0.98 });
  }

  const midSlopeCol = tint(p.meadowShadow, 0.88), shrubCol = tint(p.grass, 0.72), fenceCol = tint(p.mound, 0.82);
  for (const [sx, sy, sr] of [[28, 166, 7.5], [40, 169, 5.5], [312, 164, 8], [326, 167, 6], [-24, 170, 9], [374, 168, 8.5]] as const) {
    const x = m(sx + at(0, -14, 14));
    midHillsG
      .ellipse(x, sy, sr * 1.45, sr * 0.72).fill({ color: midSlopeCol, alpha: 0.72 })
      .ellipse(x - sr * 0.35, sy - sr * 0.28, sr * 0.85, sr * 0.56).fill({ color: shrubCol, alpha: 0.68 });
  }
  // A path comes down from the house, and a fence stands on the other side.
  midHillsG
    .moveTo(homeX + 3 * shape.side, midLine(homeX) + 2)
    .quadraticCurveTo(homeX + 32 * shape.side, 164, homeX + (shape.land ? 26 : 66) * shape.side, 178)
    .stroke({ color: tint(p.moundHighlight, 0.65), width: 2.8, cap: "round", alpha: 0.32 });
  const fence = at(246, 216, 262), posts = [0, 12, 24, 36].map((dx) => ({ x: m(fence + dx), y: 166 + dx * 0.08 }));
  for (const { x, y } of posts) midHillsG.rect(x - 0.75, y - 5.5, 1.5, 5.8).fill({ color: fenceCol, alpha: 0.72 });
  for (const up of [3, 1.2]) midHillsG.moveTo(posts[0].x, posts[0].y - up).lineTo(posts[3].x, posts[3].y - up).stroke({ color: fenceCol, width: 0.8, alpha: 0.65 });
  const stones = stoneColors(garden, light);
  for (const [x, y, r] of [[98, 174, 4.6], [105, 175.5, 2.8], [254, 175.5, 4]] as const) boulder(midHillsG, m(x + at(0, -12, 12)), y, r, stones, sun);

  const ground = meadowColor(garden, light);
  range(meadowG, shape.meadow, ground, 1, 0, 250);
  return ground;
}

/** The regions that came later draw every view in garden-views.ts. */
const biomes: Partial<Record<GardenBiome, typeof drawRollingHills>> = { hills: drawRollingHills, lake: drawLake, zen: drawZen, cliff: drawCliff, beach: drawBeach, terraces: drawTerraces, bay: drawBay, desert: drawDesert };

/** The land behind the tree. Returns the color of the ground in front. */
export function drawHills(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, horizonMistG, midHillsG, meadowG, waterFxG } = garden;
  const p = garden.palette;
  const { tint } = light;
  const fy = garden.cachedMeadow.farY;
  const biome = garden.state.biome ?? "hills", view = viewOf(placeOf(garden)), isHome = homeScene(placeOf(garden));

  farHillsG.clear();
  horizonMistG.clear();
  midHillsG.clear();
  meadowG.clear();
  waterFxG.clear();
  garden.brook = null;
  garden.waterfalls = [];

  // Three mountain ranges, the farthest almost lost in the sky. One side of each lies in the sun.
  const [farthest, farRange, nearRange] = garden.shape.ranges.map((line): Line => (x) => fy + line(x));
  const faint = view.mountains ?? (isHome === "bay" ? 0.3 : isHome === "beach" ? 0.5 : 1), haze = garden.currentHorizonColor, sun = celestial.x < HERO_X ? -1 : 1;
  const bluish = lerpColor(tint(0x7fa0b4, 0.8), garden.currentSkyStops[1], 0.25), rangeCol = tint(biome === "desert" || biome === "canyon" ? 0xb98e74 : p.farHill, 0.85);
  const sunny = lerpColor(garden.currentHaloColor, haze, 0.4), shaded = lerpColor(bluish, tint(0x4b6480), 0.45);
  for (const [line, color, light, dark, deep, mist] of [
    [farthest, lerpColor(bluish, haze, 0.62), 0.3, 0.16, 26, 0.1],
    [farRange, lerpColor(bluish, haze, 0.4), 0.34, 0.24, 26, 0.12],
    [nearRange, lerpColor(rangeCol, haze, 0.2), 0.26, 0.24, 18, 0.1],
  ] as const) {
    // Hills stand in front of the mountains, but at the sea only the water does.
    const floor = !isHome || biome === "beach" || biome === "desert" || biome === "cliff" || biome === "bay" ? 175 : fy + 26;
    range(farHillsG, line, color, faint, 0, floor);
    // Uphill to the right means that the slope looks to the left.
    slopes(farHillsG, line, sun, sunny, light * faint * (0.25 + 0.75 * celestial.daylight), deep);
    slopes(farHillsG, line, -sun, shaded, dark * faint, deep);
    if ((biome === "desert" ? view.snow : biome !== "savanna" && biome !== "island" && garden.shape.snow) && biome !== "bay" && biome !== "terraces" && line !== nearRange) snowCaps(farHillsG, line, fy - (line === farthest ? 52 : 40), lerpColor(tint(0xffffff, 0.75), haze, 0.18), 0.3 * faint);
    hazeUnder(farHillsG, line, haze, mist, 12, 4, floor);
  }
  if (!isHome) {
    // A view with a scene of its own says where the flags can be seen.
    const { ground, ridge } = drawView(garden, view.id, celestial, light);
    drawMilestones(garden, ridge, light);
    return ground;
  }
  if (biome !== "desert") drawMilestones(garden, nearRange, light);
  const ground = biomes[biome]!(garden, celestial, light);
  // Here the dunes stand before the mountains, and the flags on the dunes.
  if (biome === "desert") drawMilestones(garden, desertRidge(garden), light);
  return ground;
}
