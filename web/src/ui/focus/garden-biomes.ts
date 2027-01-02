/** The lake, the zen garden, the cliff and the beach. Each returns the color of the ground in front. */
import { boulder, glitter, grassySlope, hazeUnder, inBloom, meadowColor, palm, range, reeds, roundHill, snowCaps, sunnyEdge, treeline, water, woodColors, type StoneColors } from "./garden-land";
import { softGlow } from "./garden-shapes";
import { clamp, lerpColor, sampleSky } from "./garden-palette";
import { mulberry32, type CelestialState } from "./garden-pcg";
import { choicesOf, type Line } from "./garden-place";
import { HERO_X, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import type { Graphics } from "pixi.js";

/** What grows and lies around belongs to the land, or to the tree where there is no land of its own. */
export const randomOf = ({ shape, state }: Garden, salt: number) => mulberry32((((shape.land || state.seed) ^ salt) >>> 0) || 1);
export const sunSide = (celestial: CelestialState) => (celestial.x < HERO_X ? -1 : 1);

export const stoneColors = ({ palette: p }: Garden, { tint }: SkyLight): StoneColors =>
  ({ stone: tint(0x99a09b, 0.85), lit: tint(0xe9e2cc, 0.8), dark: tint(0x46525a, 0.9), moss: tint(p.meadowShadow, 0.85) });

/** The near meadow. Its rim lies in the sun. */
export function frontMeadow(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { tint } = light;
  const ground = meadowColor(garden, light);
  range(garden.meadowG, garden.shape.meadow, ground, 1, 0, 250);
  sunnyEdge(garden.meadowG, garden.shape.meadow, tint(garden.palette.sunlit[0]), 0.3 + celestial.daylight * 0.5);
  return ground;
}

/** A wooded shore far away, in two rows of trees with haze under them. */
export function farShore(garden: Garden, rng: () => number, line: Line, sun: number, { tint }: SkyLight, floor: number) {
  const { farHillsG: g, palette: p, currentHorizonColor: haze } = garden, tree = lerpColor(tint(p.farTree), tint(woodColors(garden)[0]), garden.shape.woods ? 0.4 : 0), hill = tint(p.farHill);
  treeline(g, rng, { from: -190, to: W + 190, step: 5, size: 11, yAt: line, colors: [lerpColor(tree, haze, 0.45), lerpColor(tree, haze, 0.34)], sun, alpha: 0.8 });
  range(g, line, hill, 0.94, 2, floor);
  treeline(g, rng, { from: -190, to: W + 190, step: 6, size: 10, yAt: (x) => line(x) + 5, colors: [tree, lerpColor(tree, hill, 0.32)], lit: lerpColor(tree, haze, 0.6), sun, alpha: 0.9 });
  hazeUnder(g, line, haze, 0.05, 7, 2, floor);
}

export function drawLake(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, currentHorizonColor: haze, palette: p } = garden;
  const { tint, bandColors } = light;
  const rng = randomOf(garden, 0x45d9f3b), sun = sunSide(celestial), top = garden.cachedMeadow.farY + 11;
  const { bank, mirror: m, land } = garden.shape, { at, often, pick } = choicesOf(land, 0x6a09e667), q1 = at(1.1, 0, 6), q2 = at(0, 0, 6), tallShore = at(1, 0.5, 2);
  const shoreLine: Line = (x) => top - 11 - tallShore * (5 * Math.sin(x * 0.021 + q1) + 3 * Math.sin(x * 0.057 + q2));
  farShore(garden, rng, shoreLine, sun, light, top + 2);
  // A pale strip of mist and pebbles where the wood meets the water.
  farHillsG.rect(-220, top - 1.2, W + 440, 2.4).fill({ color: lerpColor(haze, tint(p.moundHighlight), 0.4), alpha: 0.7 });

  const sky = sampleSky(bandColors, 0.75), high = sampleSky(bandColors, 0.3);
  const far = lerpColor(tint(0x8fc0cb, 0.7), sky, 0.62), deep = lerpColor(tint(0x3f8296, 0.8), high, 0.36);
  const wood = lerpColor(tint(p.farTree), deep, 0.4);
  water(midHillsG, rng, { top, floor: 200, far, near: (t) => lerpColor(far, deep, t ** 0.8), glint: lerpColor(sky, 0xffffff, 0.35 * celestial.daylight) });
  // The wood and the mountains upside down in the water, drawn out by the ripples.
  for (const [line, long, color, alpha] of [[(x: number) => shoreLine(x) - 34 - 9 * Math.sin(x * 0.03 + 0.7), 0.42, lerpColor(far, wood, 0.3), 0.3], [(x: number) => shoreLine(x) - 5, 0.95, wood, 0.26], [(x: number) => shoreLine(x), 0.7, wood, 0.24]] as const) {
    const low: number[] = [];
    for (let x = W + 220; x >= -220; x -= 3) low.push(x, top + (top - line(x)) * long * (0.86 + 0.14 * Math.sin(x * 0.9) + 0.1 * Math.sin(x * 0.37)));
    midHillsG.poly([-220, top, W + 220, top, ...low]).fill({ color, alpha });
  }
  for (let i = 0; i < 44; i++) {
    const t = rng(), y = top + 2 + t * 28;
    midHillsG.ellipse(-60 + rng() * (W + 120), y, 5 + t * 15, 0.25 + t * 0.35).fill({ color: lerpColor(sky, 0xffffff, 0.3 * celestial.daylight), alpha: 0.24 });
  }
  glitter(midHillsG, rng, celestial.x, top, 178, celestial.kind === "sun" ? p.sunCore : p.sunHalo, 0.55);
  // The tree looks at itself in the bay.
  const [under, , crown] = garden.cachedTree.colors.foliage.map((color) => tint(color, 0.8));
  for (let i = 0; i < 16; i++) {
    const y = top + 9 + i * 1.5, wide = 30 * Math.sin(((i + 3) / 20) * Math.PI);
    midHillsG.ellipse(HERO_X + (rng() - 0.5) * 12, y, wide * (0.6 + rng() * 0.5), 0.75).fill({ color: i % 2 ? under : crown, alpha: 0.13 });
  }

  if (often(0.5, false)) {
    // A small island with firs.
    const x = m(at(0, 196, 222)), y = top + 6, wide = at(0, 9, 15), wood = woodColors(garden);
    for (const deep of [6, 4, 2]) midHillsG.ellipse(x, y + deep * 0.7, wide * 0.8, deep).fill({ color: tint(wood[0], 0.85), alpha: 0.14 });
    midHillsG.ellipse(x, y + 0.8, wide * 1.1, 2.1).fill(tint(0x8d7a56, 0.85)).ellipse(x, y, wide, 1.8).fill(tint(p.midHill, 0.9));
    treeline(midHillsG, rng, { from: x - wide * 0.6, to: x + wide * 0.6, step: 4.5, size: 11, yAt: () => y - 1.4, colors: [tint(wood[0], 0.9), tint(wood[1], 0.9)], lit: tint(wood[2], 0.85), firs: inBloom(garden) ? tint(wood[0], 0.9) : undefined, sun, alpha: 1 });
  }

  // Land on both sides, where the grown trees stand.
  const mud = tint(0x8d7a56, 0.85), green = tint(p.midHill, 0.9);
  range(midHillsG, (x) => bank(x) - 1.4, lerpColor(far, 0xffffff, 0.4 * celestial.daylight), 0.4, 0, 240);
  range(midHillsG, (x) => bank(x) - 0.6, mud, 1, 0, 240);
  range(midHillsG, (x) => bank(x) + 1, green, 1, 0, 240);
  roundHill(midHillsG, (x) => bank(x) + 1, tint(0xd9dc84), tint(p.meadowShadow), 0.35 + celestial.daylight * 0.5);
  grassySlope(midHillsG, rng, (x) => bank(x) + 1, tint(0xb9c766), tint(p.meadowShadow));

  const reed = tint(p.blades[1][0], 0.85), pale = tint(p.blades[2][2], 0.8), brown = tint(0x6b4226, 0.85);
  for (const [plain, size] of [[126, 13], [116, 16], [108, 11], [226, 14], [236, 17], [247, 11], [-32, 15], [382, 16]] as const) {
    if (often(0.3, false)) continue;
    const x = m(plain + at(0, -7, 7));
    reeds(midHillsG, rng, x, bank(x) + 2, size, reed, pale, brown);
  }
  const stones = stoneColors(garden, light);
  for (const [plain, dy, r] of [[131, 1, 3.6], [122, 4, 2.4], [221, 2, 4], [213, 1, 2.2], [88, 1, 2.6], [270, 1, 2.8]] as const) {
    const x = m(plain + at(0, -9, 9));
    boulder(midHillsG, x, bank(x) + dy, r * at(1, 0.7, 1.5), stones, sun);
  }

  // A jetty of planks on poles, and a small boat. Some lakes have only one of them.
  const plank = tint(0xa98760, 0.85), pole = tint(0x5d4634, 0.85), jettyY = top + 11, move = at(0, -8, 14), jx = (x: number) => m(x + move);
  if (often(0.75, true)) {
    for (const x of [66, 78, 90, 102]) midHillsG.rect(jx(x + 0.75) - 0.75, jettyY - 2.5, 1.5, 8.5).fill(pole).ellipse(jx(x + 0.7), jettyY + 6, 2.6, 0.5).fill({ color: deep, alpha: 0.5 });
    midHillsG.poly([jx(52), jettyY, jx(104), jettyY - 0.4, jx(106), jettyY + 2, jx(52), jettyY + 2.6]).fill(plank).poly([jx(52), jettyY + 2.6, jx(106), jettyY + 2, jx(106), jettyY + 3, jx(52), jettyY + 3.6]).fill(pole);
    for (let x = 55; x < 105; x += 3.4) midHillsG.moveTo(jx(x), jettyY).lineTo(jx(x + 0.6), jettyY + 2.4).stroke({ color: pole, width: 0.3, alpha: 0.6 });
  }
  if (often(0.7, true)) {
    const bx = land ? at(0, 134, 151) : 121, by = land ? top + at(0, 9, 18) : jettyY, hull = tint([0xb4573f, 0x3f6f8a, 0xe0b04c, 0x5e7f4e][pick(4)], 0.8), x = (dx: number) => m(bx + dx);
    midHillsG.ellipse(x(0), by + 4, 10, 1).fill({ color: deep, alpha: 0.5 })
      .moveTo(x(-11), by).quadraticCurveTo(x(-8), by + 4.6, x(0), by + 4.4).quadraticCurveTo(x(8), by + 4.4, x(10.5), by - 0.6).quadraticCurveTo(x(0), by + 2, x(-11), by).closePath().fill(hull)
      .moveTo(x(-11), by).quadraticCurveTo(x(0), by + 2, x(10.5), by - 0.6).stroke({ color: tint(0xf0dcb4, 0.8), width: 0.7 });
  }

  const pad = tint(0x5f9a4c, 0.85), padLight = tint(0x9cc66a, 0.8), petal = tint(p.sakuraLight, 0.5);
  for (const [plain, y, r] of [[146, 171, 4.6], [156, 174, 3.4], [139, 174.5, 3], [203, 172, 4.2], [194, 175, 3], [211, 175, 3.2], [168, 168, 2.6], [186, 167, 2.4]] as const) {
    const x = m(plain + at(0, -9, 9));
    if (bank(x) < y + 1.5) continue;
    const notch = rng() * 6;
    midHillsG.ellipse(x, y + 0.5, r * 1.06, r * 0.36).fill({ color: deep, alpha: 0.55 }).ellipse(x, y, r, r * 0.34).fill(pad).ellipse(x - r * 0.12, y - r * 0.05, r * 0.72, r * 0.2).fill({ color: padLight, alpha: 0.5 })
      .poly([x, y, x + Math.cos(notch) * r, y + Math.sin(notch) * r * 0.34, x + Math.cos(notch + 0.45) * r, y + Math.sin(notch + 0.45) * r * 0.34]).fill(deep);
    if (r > 3.1) {
      for (const [dx, tall] of [[-1.3, 1.5], [1.3, 1.5], [-0.7, 2.3], [0.7, 2.3], [0, 2.6]] as const) midHillsG.poly([x, y - 0.3, x + dx - 0.45, y - tall * 0.7, x + dx, y - tall - 0.4, x + dx + 0.45, y - tall * 0.7]).fill(dx ? petal : lerpColor(petal, 0xffffff, 0.4));
      midHillsG.circle(x, y - 0.9, 0.5).fill(tint(0xf6c445, 0.5));
    }
  }
  return frontMeadow(garden, celestial, light);
}

/** A gate of the shrine: two leaning posts, a bent roof and a beam. */
export function torii(g: Graphics, x: number, y: number, h: number, red: number, dark: number, lit: number) {
  const half = h * 0.42;
  g.ellipse(x, y, half * 1.5, h * 0.05).fill({ color: dark, alpha: 0.35 });
  for (const side of [-1, 1]) {
    g.poly([x + side * half - h * 0.045, y, x + side * half * 0.88 - h * 0.035, y - h * 0.9, x + side * half * 0.88 + h * 0.035, y - h * 0.9, x + side * half + h * 0.045, y]).fill(red)
      .rect(x + side * half - h * 0.06, y - h * 0.08, h * 0.12, h * 0.08).fill(dark);
  }
  g.rect(x - half * 1.12, y - h * 0.7, half * 2.24, h * 0.065).fill(red).rect(x - h * 0.03, y - h * 0.84, h * 0.06, h * 0.15).fill(red)
    .moveTo(x - half * 1.55, y - h * 1.02).quadraticCurveTo(x, y - h * 0.9, x + half * 1.55, y - h * 1.02).lineTo(x + half * 1.45, y - h * 0.88).quadraticCurveTo(x, y - h * 0.8, x - half * 1.45, y - h * 0.88).closePath().fill(red)
    .moveTo(x - half * 1.62, y - h * 1.06).quadraticCurveTo(x, y - h * 0.94, x + half * 1.62, y - h * 1.06).lineTo(x + half * 1.55, y - h * 0.98).quadraticCurveTo(x, y - h * 0.87, x - half * 1.55, y - h * 0.98).closePath().fill(dark)
    .moveTo(x - half * 1.4, y - h * 0.94).quadraticCurveTo(x, y - h * 0.84, x + half * 1.4, y - h * 0.94).stroke({ color: lit, width: h * 0.02, alpha: 0.6 });
}

/** A pagoda with bent roofs. Its windows glow in the dark. */
export function pagoda(g: Graphics, x: number, y: number, size: number, roof: number, wall: number, lit: number, glow: number) {
  for (let floor = 0; floor < 4; floor++) {
    const w = size * (0.46 - floor * 0.07), low = y - floor * size * 0.27;
    g.rect(x - w * 0.56, low - size * 0.2, w * 1.12, size * 0.2).fill(wall).rect(x - w * 0.12, low - size * 0.15, w * 0.24, size * 0.1).fill({ color: 0xfde08a, alpha: glow })
      .moveTo(x - w * 1.2, low - size * 0.17).quadraticCurveTo(x - w * 0.6, low - size * 0.21, x - w * 0.3, low - size * 0.31).lineTo(x + w * 0.3, low - size * 0.31).quadraticCurveTo(x + w * 0.6, low - size * 0.21, x + w * 1.2, low - size * 0.17).closePath().fill(roof)
      .moveTo(x - w * 1.15, low - size * 0.18).quadraticCurveTo(x - w * 0.6, low - size * 0.22, x - w * 0.3, low - size * 0.31).stroke({ color: lit, width: size * 0.014, alpha: 0.5 });
  }
  g.rect(x - size * 0.012, y - size * 1.36, size * 0.024, size * 0.26).fill(roof);
}

/** A stalk of bamboo that bends under its leaves. */
export function bamboo(g: Graphics, rng: () => number, x: number, y: number, tall: number, colors: { stem: number; lit: number; joint: number; leaf: number; leafLit: number }) {
  const bend = (x < HERO_X ? 1 : -1) * tall * (0.06 + rng() * 0.12), wide = 1.1 + rng() * 0.6;
  const at = (t: number) => ({ x: x + bend * t * t, y: y - tall * t });
  for (let i = 0; i < 9; i++) {
    const a = at(i / 9), b = at((i + 0.95) / 9), w = wide * (1 - i * 0.07);
    g.poly([a.x - w, a.y, b.x - w * 0.92, b.y, b.x + w * 0.92, b.y, a.x + w, a.y]).fill(colors.stem).poly([a.x - w * 0.6, a.y, b.x - w * 0.5, b.y, b.x - w * 0.05, b.y, a.x - w * 0.1, a.y]).fill({ color: colors.lit, alpha: 0.6 })
      .rect(b.x - w * 1.15, b.y - 0.35, w * 2.3, 0.7).fill(colors.joint);
    if (i < 3) continue;
    for (let k = 0; k < 6; k++) {
      const side = k % 2 ? 1 : -1, long = 6 + rng() * 6, drop = 0.1 + rng() * 0.9, lx = b.x + side * (1 + rng() * 5), ly = b.y - 2 + rng() * 8;
      const tx = lx + side * Math.cos(drop) * long, ty = ly + Math.sin(drop) * long, nx = -Math.sin(drop) * 0.85, ny = side * Math.cos(drop) * 0.85;
      g.poly([lx, ly, (lx * 2 + tx) / 3 + nx, (ly * 2 + ty) / 3 + ny, tx, ty, (lx * 2 + tx) / 3 - nx, (ly * 2 + ty) / 3 - ny]).fill(rng() < 0.4 ? colors.leafLit : colors.leaf);
    }
  }
}

export function drawZen(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG, palette: p } = garden;
  const { tint } = light;
  const rng = randomOf(garden, 0x27d4eb2f), sun = sunSide(celestial), fy = garden.cachedMeadow.farY, dark = 1 - celestial.daylight;
  const { shape } = garden, { bank: shore, mirror: m, land } = shape, { at, often } = choicesOf(land, 0x3c6ef35f);
  const farLine: Line = (x) => shape.farHill(x, fy);
  farShore(garden, rng, farLine, sun, light, 182);
  const towerX = m(at(268, 224, 264)), gateX = m(at(56, 84, 126));
  if (often(0.75, true)) pagoda(farHillsG, towerX, farLine(towerX) + 5, at(26, 21, 31), tint(0x4d5a66, 0.9), tint(0xb7694f, 0.85), tint(0xdfe4dc, 0.8), 0.35 + dark * 0.6);
  torii(farHillsG, gateX, farLine(gateX) + 9, at(24, 19, 28), tint(0xcf4a35, 0.75), tint(0x3a3340, 0.9), tint(0xffb08a, 0.7));

  // A wall with a tiled roof around the raked sand.
  const wall = tint(0xe6dcc6, 0.82), tile = tint(0x5c6670, 0.88), tileLit = tint(0x9aa6ac, 0.85);
  midHillsG.rect(-220, 145, W + 440, 8).fill(wall).rect(-220, 150.6, W + 440, 2.4).fill({ color: tint(0x8c7f6c, 0.85), alpha: 0.6 })
    .rect(-220, 141.6, W + 440, 3.6).fill(tile).rect(-220, 145, W + 440, 1).fill({ color: tile, alpha: 0.4 }).rect(-220, 141.2, W + 440, 0.8).fill(tileLit);
  for (let x = -218; x < W + 220; x += 3.2) midHillsG.rect(x, 142, 0.7, 3.2).fill({ color: tileLit, alpha: 0.5 });

  const sand = tint(0xeae1cc, 0.75), furrow = tint(0xb3a488, 0.78), crest = tint(0xfffaea, 0.6);
  midHillsG.rect(-220, 153, W + 440, 90).fill(sand);
  for (let i = 0; i < 5; i++) midHillsG.rect(-220, 153, W + 440, 1 + i * 1.3).fill({ color: furrow, alpha: 0.12 });
  // The rake goes in long lines, and in rings around the stones.
  const third = often(0.5, false), islands = [[m(at(142, 134, 150)), at(163, 158, 166), at(15, 11, 17)], [m(at(207, 196, 214)), at(160, 158, 167), at(13, 10, 16)], [m(at(176, 168, 182)), at(169, 157, 162), third ? 9 : 0]] as const;
  const rake = (points: number[]) => {
    for (const [dy, color, alpha] of [[0, furrow, 0.5], [0.55, crest, 0.7]] as const) {
      midHillsG.moveTo(points[0], points[1] + dy);
      for (let i = 2; i < points.length; i += 2) midHillsG.lineTo(points[i], points[i + 1] + dy);
      midHillsG.stroke({ color, width: 0.5, alpha });
    }
  };
  for (let y = 156; y < 182; y += 1.5 + (y - 154) * 0.045) {
    const points: number[] = [];
    for (let x = 60; x <= 290; x += 4) {
      // The lines swing around the rings.
      const push = islands.reduce((sum, [ix, iy, r]) => sum + (r ? Math.sign(y - iy + 0.01) * 5 * Math.exp(-(((x - ix) / (r * 1.3)) ** 2) - ((y - iy) / 7) ** 2) : 0), 0);
      points.push(x, y + push);
    }
    rake(points);
  }
  const stones = stoneColors(garden, light);
  for (const [x, y, r] of islands) {
    if (!r) continue;
    midHillsG.ellipse(x, y, r + 2, (r + 2) * 0.3).fill(sand);
    for (let ring = 0; ring < 3; ring++) midHillsG.ellipse(x, y, r - ring * 2.6, (r - ring * 2.6) * 0.3).stroke({ color: furrow, width: 0.5, alpha: 0.55 }).ellipse(x, y + 0.5, r - ring * 2.6, (r - ring * 2.6) * 0.3).stroke({ color: crest, width: 0.45, alpha: 0.7 });
    midHillsG.ellipse(x, y + 0.6, 7, 1.9).fill(tint(p.meadowShadow, 0.85));
    boulder(midHillsG, x - 1.5, y, 5, stones, sun);
    boulder(midHillsG, x + 3.6, y + 0.8, 2.6, stones, sun);
  }

  const moss = tint(p.midHill, 0.9), bank: Line = (x) => shore(x) + 1;
  range(midHillsG, shore, tint(0x7f7a62, 0.85), 0.8, 0, 240);
  range(midHillsG, bank, moss, 1, 0, 240);
  roundHill(midHillsG, bank, tint(0xd9dc84), tint(p.meadowShadow), 0.35 + celestial.daylight * 0.5);
  grassySlope(midHillsG, rng, bank, tint(0xb9c766), tint(p.meadowShadow));
  // Clipped bushes.
  const bush = tint(0x3f7048, 0.88), bushLit = tint(0x8fb35c, 0.85);
  for (const [plain, r] of [[108, 7], [97, 5], [118, 4], [244, 7.5], [256, 5], [234, 4], [20, 6], [330, 7]] as const) {
    const x = m(plain + at(0, -8, 8)), y = shore(x) + 5;
    midHillsG.ellipse(x, y, r * 1.25, r * 0.3).fill({ color: tint(p.meadowShadow, 0.85), alpha: 0.6 }).ellipse(x, y - r * 0.42, r, r * 0.6).fill(bush);
    for (let i = 0; i < 4; i++) midHillsG.ellipse(x + sun * r * (0.1 + i * 0.05), y - r * (0.52 + i * 0.08), r * (0.8 - i * 0.16), r * (0.42 - i * 0.09)).fill({ color: bushLit, alpha: 0.2 });
  }

  const ground = frontMeadow(garden, celestial, light);
  const rocks = at(0, -14, 8);
  boulder(meadowG, m(116 + rocks), 188, at(9, 6, 11), stones, sun);
  boulder(meadowG, m(127 + rocks), 190, 5, stones, sun);
  boulder(meadowG, m(244 - rocks), 189, at(8, 5, 10), stones, sun);
  // A stone lantern. Its glow is drawn with the moving things.
  const lx = shape.lanternX, ly = 182, { stone, lit, dark: shadow } = stones;
  meadowG.ellipse(lx, ly, 6.5, 1.6).fill({ color: shadow, alpha: 0.4 }).rect(lx - 3.6, ly - 2, 7.2, 2.2).fill(stone).rect(lx - 1.5, ly - 9, 3, 7).fill(stone).rect(lx - 3.8, ly - 10.4, 7.6, 1.8).fill(stone)
    .rect(lx - 2.8, ly - 15, 5.6, 4.8).fill(stone).rect(lx - 1.7, ly - 14.2, 3.4, 3.2).fill({ color: 0xffdf8c, alpha: 0.95 })
    .moveTo(lx - 7, ly - 14.4).quadraticCurveTo(lx - 2.5, ly - 16, lx, ly - 19.6).quadraticCurveTo(lx + 2.5, ly - 16, lx + 7, ly - 14.4).closePath().fill(shadow).circle(lx, ly - 20, 1.1).fill(stone)
    .moveTo(lx + sun * 6.6, ly - 14.7).quadraticCurveTo(lx + sun * 2.4, ly - 16.2, lx, ly - 19.4).stroke({ color: lit, width: 0.6, alpha: 0.8 }).rect(lx + sun * 0.8 - 0.4, ly - 9, 0.8, 7).fill({ color: lit, alpha: 0.6 });

  const cane = { stem: tint(0x6f9a4a, 0.85), lit: tint(0xc4d98a, 0.8), joint: tint(0x4b6f3a, 0.88), leaf: tint(0x3f7a45, 0.88), leafLit: tint(0x8dbb55, 0.82) };
  for (const [x, y, tall] of [[-78, 200, 118], [-62, 194, 100], [-44, 198, 124], [-20, 196, 104], [2, 199, 112], [14, 194, 88], [337, 194, 92], [350, 199, 116], [371, 196, 102], [394, 198, 124], [412, 194, 104], [430, 200, 118]] as const) if (!often(0.25, false)) bamboo(meadowG, rng, x + at(0, -9, 9), y, tall * at(1, 0.8, 1.15), cane);
  // On some lands a few canes stand near enough to frame the tree.
  if (often(0.55, false)) for (const x of [82, 90, 97]) bamboo(meadowG, rng, m(x + at(0, -3, 3)), at(0, 188, 194), at(0, 74, 104), cane);
  return ground;
}

/** Rows of soft balls that shine on top: clouds seen from above. */
export function cloudSea({ currentHorizonColor: haze }: Garden, { tint }: SkyLight, rng: () => number, sun: number, g: Graphics, from: number, to: number, rows: number, size: number, veil: number) {
  const white = lerpColor(tint(0xffffff, 0.8), haze, 0.12), hollow = lerpColor(tint(0xa9bfd3, 0.9), haze, 0.35);
  for (let row = 0; row < rows; row++) {
    const t = row / Math.max(1, rows - 1), y = from + (to - from) * t, r = size * (0.6 + t * 0.8);
    g.rect(-220, y, W + 440, 260 - y).fill({ color: lerpColor(haze, hollow, 0.3 + t * 0.4), alpha: veil });
    for (let x = -210 + rng() * r; x < W + 210; x += r * (0.7 + rng() * 0.8)) {
      const cy = y + (rng() - 0.5) * r * 0.3, ball = r * (0.7 + rng() * 0.6);
      for (const part of [1, 0.84, 0.66, 0.46]) g.ellipse(x - sun * (1 - part) * ball * 0.1, cy + (1 - part) * ball * 0.1, ball * part, ball * 0.36 * part).fill({ color: hollow, alpha: 0.12 });
      for (const part of [0.86, 0.68, 0.5, 0.32]) g.ellipse(x + sun * (1 - part) * ball * 0.35, cy - (1.1 - part) * ball * 0.24, ball * part, ball * 0.3 * part).fill({ color: white, alpha: 0.2 });
    }
  }
}

export function drawCliff(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG, currentHorizonColor: haze, palette: p } = garden;
  const { tint } = light;
  const rng = randomOf(garden, 0x3c6ef372), sun = sunSide(celestial), fy = garden.cachedMeadow.farY, stones = stoneColors(garden, light), { stone, lit, dark } = stones;
  const { shape } = garden, { mirror: m } = shape, { at } = choicesOf(shape.land, 0x510e527f), [k1, k2, k3, tall, broad] = [at(0.9, 0, 6), at(0, 0, 6), at(0, 0, 6), at(30, 20, 46), at(0.024, 0.017, 0.034)];
  const white = lerpColor(tint(0xffffff, 0.8), haze, 0.12);

  // Sharp peaks stand out of the clouds.
  const peaks: Line = (x) => fy + 10 - tall * Math.abs(Math.sin(x * broad + k1)) ** 1.6 - 5 * Math.abs(Math.sin(x * 0.11 + k2)) - 2 * Math.sin(x * 0.31 + k3);
  const rock = lerpColor(tint(0x6f8797, 0.88), haze, 0.3);
  range(farHillsG, peaks, rock, 1, 0, 175);
  for (let x = -218; x < W + 220; x += 4) {
    // Each face between two points of the ridge has its own light.
    const a = peaks(x), b = peaks(x + 4), up = (a - b) * -sun;
    farHillsG.poly([x, a, x + 4, b, x + 4 + 7, b + 16, x + 5, a + 18]).fill({ color: up > 0 ? lit : dark, alpha: clamp(Math.abs(up) * 0.09, 0, 0.3) });
  }
  if (shape.snow) snowCaps(farHillsG, peaks, fy - tall * 0.3, white, 0.36);
  hazeUnder(farHillsG, peaks, haze, 0.13, 9, 4, 175);
  cloudSea(garden, light, rng, sun, farHillsG, fy + 6, fy + 16, 3, 15, 0.16);

  // Islands that float over the clouds, with grass on top, roots under them and a thin fall of water.
  const grassTop = tint(p.meadow, 0.88), grassLit = tint(0xd9dc84, 0.85);
  shape.islets.forEach((islet, i) => {
    const y = fy + islet.topOffset + 2, wide = islet.xMax - islet.xMin, tips = 11;
    const deep = (t: number) => (Math.sin(t * Math.PI) ** 0.7 * 15 + (i === 1 ? 3 : 6) * Math.sin(t * Math.PI) ** 6) * (0.72 + 0.5 * rng());
    const low = Array.from({ length: tips }, (_, k) => ({ x: islet.xMin + (wide * k) / (tips - 1), y: y + (k % (tips - 1) ? 3 + deep(k / (tips - 1)) : 1.5) }));
    farHillsG.poly([islet.xMin, y, islet.xMax, y, ...[...low].reverse().flatMap((point) => [point.x, point.y])]).fill(stone);
    for (let k = 0; k < tips - 1; k++) {
      const a = low[k], b = low[k + 1], bright = (k + i) % 2 === 0;
      farHillsG.poly([a.x, y, b.x, y, b.x, b.y, (a.x + b.x) / 2, (a.y + b.y) / 2 - 2, a.x, a.y]).fill({ color: bright ? lit : dark, alpha: (bright ? 0.24 : 0.3) * (sun * (k - tips / 2) > 0 === bright ? 1.2 : 0.6) });
      if (k > 0) farHillsG.poly([a.x - 1, a.y - 1.5, a.x + 1, a.y - 1.5, a.x + (rng() - 0.5) * 2, a.y + 2 + rng() * 4]).fill({ color: dark, alpha: 0.5 });
    }
    farHillsG.ellipse(islet.xMin + wide / 2, y + 0.4, wide * 0.52, 2.6).fill(grassTop).ellipse(islet.xMin + wide / 2, y - 0.5, wide * 0.48, 1.4).fill({ color: grassLit, alpha: 0.5 });
    for (let k = 0; k < wide / 2.2; k++) {
      const x = islet.xMin + rng() * wide;
      farHillsG.poly([x - 0.7, y + 1, x + (rng() - 0.5) * 2, y + 3.5 + rng() * 4, x + 0.7, y + 1]).fill(k % 3 ? grassTop : grassLit);
    }
    if (i !== 1) {
      const fall = i ? islet.xMin + 11 : islet.xMax - 11;
      garden.waterfalls.push({ x: fall, y });
      for (let k = 0; k < 6; k++) farHillsG.poly([fall - 2.4, y, fall + 2.4, y, fall + 3 + k * 0.5, y + 16 + k * 5, fall - 3 - k * 0.5, y + 16 + k * 5]).fill({ color: white, alpha: 0.2 });
    }
  });
  cloudSea(garden, light, rng, sun, midHillsG, fy + 24, fy + 42, 5, 22, 0.14);

  // Crags hold the ledge on both sides, and the grass goes over the edge.
  const ground = frontMeadow(garden, celestial, light);
  for (const [x, dy, r] of [[-70, 9, 22], [-38, 6, 14], [-8, 5, 9], [66, 4, 5], [78, 5, 3], [284, 4, 5.5], [297, 5, 3.4], [352, 6, 10], [386, 8, 17], [420, 10, 24]] as const) boulder(meadowG, m(x + at(0, -10, 10)), shape.meadow(x) + dy, r * at(1, 0.75, 1.3), stones, sun);
  return ground;
}

export function drawBeach(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG, palette: p, currentHorizonColor: haze } = garden;
  const { tint, bandColors } = light;
  const rng = randomOf(garden, 0x165667b1), sun = sunSide(celestial), fy = garden.cachedMeadow.farY, top = fy + 9, stones = stoneColors(garden, light);
  const { shape } = garden, { mirror: m, tide, land } = shape, { at, often, pick } = choicesOf(land, 0x9b05688c);

  // Two wooded capes, and the sea between them.
  const { left, right } = shape.headlands, high = at(13, 7, 19), hill = at(0, 0, 6);
  const cape: Line = (x) => {
    const inside = x < HERO_X ? (left.xMax + 12 - x) / 150 : (x - right.xMin + 12) / 150;
    return inside <= 0 ? top + 2 : top + 1 - high * Math.sqrt(Math.min(1, inside)) - 1.4 * Math.sin(x * 0.12 + hill);
  };
  const green = tint(p.farHill), wood = lerpColor(tint(p.farTree), tint(woodColors(garden)[0]), shape.woods ? 0.4 : 0);
  range(farHillsG, cape, lerpColor(green, haze, 0.12), 1, 0, top + 2);
  for (const [from, to] of [[-190, left.xMax], [right.xMin, W + 190]] as const) treeline(farHillsG, rng, { from, to, step: 6, size: 8, yAt: (x) => cape(x) + 1, colors: [wood, lerpColor(wood, green, 0.35)], lit: lerpColor(wood, haze, 0.6), sun, alpha: 0.88 });
  hazeUnder(farHillsG, cape, haze, 0.05, 5, 1.6, top + 2);

  // A lighthouse with a red band.
  const lx = land ? (shape.side < 0 ? right.xMin + at(0, 4, 26) : left.xMax - at(0, 4, 26)) : 32, ly = cape(lx) + 2, chalk = tint(0xf4efe2, 0.75), night = 1 - celestial.daylight;
  if (often(0.6, true)) {
    farHillsG.poly([lx - 3, ly, lx - 1.9, ly - 17, lx + 1.9, ly - 17, lx + 3, ly]).fill(chalk).poly([lx - 2.6, ly - 6, lx - 2.25, ly - 11, lx + 2.25, ly - 11, lx + 2.6, ly - 6]).fill(tint(0xc8553d, 0.8))
      .poly([lx, ly, lx, ly - 17, lx - sun * 1.9, ly - 17, lx - sun * 3, ly]).fill({ color: stones.dark, alpha: 0.22 }).rect(lx - 2.8, ly - 18, 5.6, 1.1).fill(stones.dark).rect(lx - 1.5, ly - 21, 3, 3).fill(0xffe9a0).poly([lx - 2.2, ly - 21, lx, ly - 23.6, lx + 2.2, ly - 21]).fill(tint(0xc8553d, 0.8));
    softGlow(farHillsG, lx, ly - 19.5, 10, 0xfde68a, 0.14 + night * 0.42);
  }

  const sky = sampleSky(bandColors, 0.72), far = lerpColor(tint(0x3f8fb4, 0.8), sky, 0.34), shallow = lerpColor(tint(0x6fd0cd, 0.78), sky, 0.14), bright = lerpColor(sky, 0xffffff, 0.5 * celestial.daylight);
  water(midHillsG, rng, { top, floor: 190, far, near: (t) => lerpColor(far, shallow, t ** 1.2), glint: bright });
  midHillsG.rect(-220, top - 0.4, W + 440, 1.4).fill({ color: haze, alpha: 0.5 });
  glitter(midHillsG, rng, celestial.x, top, 172, celestial.kind === "sun" ? p.sunCore : p.sunHalo, 0.6);
  // Sails far out.
  for (let i = land ? pick(4) : 1; i > 0; i--) {
    const x = land ? at(0, 128, 236) : 227, y = top + at(4, 2, 9), s = at(1, 0.6, 1.3), cloth = i % 2 ? tint(0xf0b48a, 0.75) : tint(0xd9785f, 0.8);
    midHillsG.poly([x - 5 * s, y, x + 5 * s, y, x + 3.5 * s, y + 1.6 * s, x - 3.5 * s, y + 1.6 * s]).fill(tint(0x7a5743, 0.8)).poly([x - 0.4 * s, y - 0.4 * s, x - 0.4 * s, y - 9 * s, x - 5.4 * s, y - 0.4 * s]).fill(chalk).poly([x + 0.4 * s, y - 0.4 * s, x + 0.4 * s, y - 7.4 * s, x + 4 * s, y - 0.4 * s]).fill(cloth);
  }

  // The sand is dark and smooth where the last wave has been, and dry above.
  const sand = lerpColor(tint(0xecd9ac, 0.9), 0x3d4a72, night * 0.42), wet = lerpColor(tint(0xb79a6c, 0.9), 0x2c3a62, night * 0.42), foam = lerpColor(tint(0xffffff, 0.55), sky, 0.08);
  for (let i = 0; i < 4; i++) range(meadowG, tide, i ? wet : foam, i ? 0.4 : 0.5, i * 1.1, 250);
  for (let i = 0; i < 6; i++) range(meadowG, tide, sand, 0.42, 4.4 + i * 1.5, 250);
  range(meadowG, tide, sand, 1, 14, 250);
  if (often(0.65, false)) {
    const colors = { bark: tint(0x7d6448, 0.88), barkLit: tint(0xa88a63, 0.85), leaf: tint(0x3c7f4a, 0.88), leafLit: tint(0x8fbf57, 0.84) }, x = at(0, 74, 104);
    for (const [dx, tall] of pick(2) ? [[0, 66], [13, 48]] as const : [[0, 60]] as const) palm(meadowG, rng, m(x + dx), 187 + dx * 0.2, tall, shape.side * (dx ? 1 : -1), colors);
  }
  return sand;
}

/** Ripples of the wind, shells, a starfish and driftwood on the dry sand. `desert`: only the ripples, in the colors of the dunes. */
export function drawSand(garden: Garden, light: SkyLight, celestial: CelestialState, desert = false) {
  const g = garden.meadowG, rng = randomOf(garden, 0x5bd1e995), sun = sunSide(celestial), stones = stoneColors(garden, light), { tint } = light, { mirror: m, land } = garden.shape, { at } = choicesOf(land, 0x1f35a7bd);
  const night = 1 - celestial.daylight, shade = lerpColor(tint(desert ? 0xa9683f : 0xb08f5c, 0.9), 0x27345c, night * 0.6), shine = lerpColor(tint(desert ? 0xffe0ae : 0xfff3cf, 0.8), 0x5f6f9c, night * 0.6);
  // Low dunes: soft wide humps, bright toward the sun.
  for (let i = 0; i < 20; i++) {
    const y = 200 + rng() * 200, size = 0.6 + (y - 180) / 170, x = -110 + rng() * (W + 220);
    for (const part of [1, 0.8, 0.6, 0.4]) g.ellipse(x, y, 62 * size * part, 6.5 * size * part).fill({ color: i % 2 ? shine : shade, alpha: 0.05 });
  }
  for (let y = 190; y < 404; y += 2.6 + (y - 185) * 0.034) {
    const size = 0.5 + (y - 180) / 150;
    for (let x = -120 + rng() * 40; x < W + 120; x += (20 + rng() * 40) * size) {
      const long = (12 + rng() * 26) * size, bow = (rng() - 0.35) * 3 * size, tilt = (rng() - 0.5) * 2 * size;
      if (Math.abs(x + long / 2 - HERO_X) < 30 && y < 196) continue;
      // Each ripple gets thin at both ends: a lens of shadow and a lens of light above it.
      for (const [dy, color, alpha, thick] of [[0, shade, 0.2, 0.6], [-0.75 * size, shine, 0.34, 0.5]] as const) {
        g.moveTo(x, y + dy).quadraticCurveTo(x + long / 2, y + dy + bow - thick * size, x + long, y + dy + tilt).quadraticCurveTo(x + long / 2, y + dy + bow + thick * size, x, y + dy).closePath().fill({ color, alpha });
      }
    }
  }
  for (let i = 0; i < 420; i++) {
    const y = 184 + rng() ** 0.8 * 218, r = (0.14 + rng() * 0.22) * (0.6 + (y - 180) / 150);
    g.ellipse(-110 + rng() * (W + 220), y, r * 1.3, r).fill({ color: i % 3 ? shade : shine, alpha: 0.5 });
  }
  if (desert) return;
  const pearl = tint(0xfff1e0, 0.6), rose = tint(0xe9a48f, 0.7), coral = tint(0xe07a4f, 0.78);
  for (let i = 0; i < 16; i++) {
    const y = 192 + rng() ** 1.3 * 170, x = -60 + rng() * (W + 120), r = (1.1 + rng()) * (0.7 + (y - 180) / 130), turn = (rng() - 0.5) * 1.4;
    if (Math.abs(x - HERO_X) < 40 && y < 206) continue;
    const at = (a: number, far: number) => [x + Math.sin(a + turn) * r * far, y - Math.cos(a + turn) * r * far * 0.8] as const;
    g.ellipse(x - sun * r * 0.3, y + r * 0.12, r * 1.05, r * 0.34).fill({ color: shade, alpha: 0.5 });
    if (i % 5 === 0) {
      // A starfish.
      const points = Array.from({ length: 10 }, (_, k) => at((k * Math.PI) / 5, k % 2 ? 0.52 : 1.35)).flat();
      g.poly(points).fill(coral).circle(...at(0, 0), r * 0.3).fill({ color: pearl, alpha: 0.35 });
      continue;
    }
    // A fan with ribs.
    const color = i % 2 ? pearl : lerpColor(pearl, rose, 0.6), fan = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
    g.poly([...at(0, -0.35), ...fan.flatMap((a) => at(a, 1 + 0.06 * Math.cos(a * 9)))]).fill(color);
    for (const a of fan.slice(1, -1)) g.moveTo(...at(0, -0.25)).lineTo(...at(a, 0.92)).stroke({ color: rose, width: r * 0.08, alpha: 0.7 });
  }
  // Driftwood.
  const bark = tint(0xa08a70, 0.82), barkLit = tint(0xe0d0b4, 0.75);
  for (const [plainX, plainY, size, plainWay] of [[76, 214, 1, 1], [292, 246, 1.5, -1]] as const) {
    const x = m(plainX + at(0, -14, 26)), y = plainY + at(0, -10, 40), way = plainWay * garden.shape.side;
    const px = (t: number) => x + t * way * 30 * size, py = (t: number, side: number) => y - Math.sin(t * 2.4) * 1.5 * size + side * (1.5 - t * 1.05) * size + Math.sin(t * 9) * 0.3;
    g.ellipse(x + way * 14 * size, y + 1.8 * size, 16 * size, 1.1 * size).fill({ color: shade, alpha: 0.4 });
    const ts = [0, 0.2, 0.4, 0.6, 0.8, 1];
    g.poly([...ts.flatMap((t) => [px(t), py(t, -1)]), ...[...ts].reverse().flatMap((t) => [px(t), py(t, 1)])]).fill(bark)
      .poly([px(0.5), py(0.5, -0.7), px(0.68), py(0.68, -1) - 1.6 * size, px(0.86), py(0.86, -1) - 4.4 * size, px(0.74), py(0.74, -1) - 0.8 * size, px(0.62), py(0.62, 0)]).fill(bark)
      .poly([...ts.flatMap((t) => [px(t), py(t, -1)]), ...[...ts].reverse().flatMap((t) => [px(t), py(t, -0.35)])]).fill({ color: barkLit, alpha: 0.6 });
  }
  for (const [x, y, r] of [[34, 206, 6], [46, 209, 3.4], [318, 201, 5], [-34, 232, 9], [386, 226, 8]] as const) boulder(g, m(x + at(0, -12, 12)), y + at(0, -4, 12), r * at(1, 0.7, 1.4), stones, sun, false);
}
