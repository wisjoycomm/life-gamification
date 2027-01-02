/** The two kinds of places that only Premium has: rice terraces and a bay of limestone towers. Each returns the color of the ground in front. */
import { frontMeadow, randomOf, stoneColors, sunSide } from "./garden-biomes";
import { boulder, glitter, hazeUnder, inBloom, leafClump, range, treeline, water, woodColors } from "./garden-land";
import { softGlow } from "./garden-shapes";
import { lerpColor, sampleSky } from "./garden-palette";
import type { CelestialState } from "./garden-pcg";
import { choicesOf, type Line } from "./garden-place";
import { HERO_X, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import type { Graphics } from "pixi.js";

/** A house on stilts with a deep thatched roof. Its window glows in the dark. */
export function stiltHouse(g: Graphics, x: number, y: number, s: number, { wood, roof, lit, night }: { wood: number; roof: number; lit: number; night: number }) {
  g.ellipse(x, y + 0.4 * s, 9 * s, 1.2 * s).fill({ color: wood, alpha: 0.35 });
  for (const dx of [-6, -2, 2, 6]) g.rect(x + dx * s - 0.35 * s, y - 4.5 * s, 0.7 * s, 4.8 * s).fill(wood);
  g.rect(x - 7 * s, y - 5.2 * s, 14 * s, 0.9 * s).fill(wood).rect(x - 6 * s, y - 9 * s, 12 * s, 4 * s).fill(lerpColor(wood, lit, 0.35));
  for (let dx = -5; dx < 6; dx += 1.6) g.rect(x + dx * s, y - 9 * s, 0.25 * s, 3.9 * s).fill({ color: wood, alpha: 0.6 });
  g.moveTo(x - 9.4 * s, y - 7.6 * s).quadraticCurveTo(x - 6 * s, y - 10 * s, x - 4.4 * s, y - 15 * s).lineTo(x + 4.4 * s, y - 15 * s).quadraticCurveTo(x + 6 * s, y - 10 * s, x + 9.4 * s, y - 7.6 * s).closePath().fill(roof)
    .moveTo(x - 8.6 * s, y - 8 * s).quadraticCurveTo(x - 5.4 * s, y - 10.4 * s, x - 4 * s, y - 14.8 * s).lineTo(x + 0.6 * s, y - 14.8 * s).lineTo(x - 1 * s, y - 8 * s).closePath().fill({ color: lit, alpha: 0.28 });
  g.rect(x + 1.4 * s, y - 7.6 * s, 1.8 * s, 2 * s).fill({ color: 0xfde08a, alpha: 0.35 + night * 0.6 });
  if (night > 0) softGlow(g, x + 2.3 * s, y - 6.6 * s, 9 * s, 0xfde68a, night * 0.24);
}

/** The rice of the steps, by land: ripe, under water, young. */
export const RICE = [[0xc9932c, 0xe5b944, 0xf8dd7e], [0x7fb0b8, 0xa9ccd0, 0xd8e9e4], [0x4f8f3f, 0x74b04c, 0xb7d873]] as const;

export function drawTerraces(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, palette: p, currentHorizonColor: haze, shape, wilt } = garden, { tint, bandColors } = light;
  const rng = randomOf(garden, 0x2b7e1516), sun = sunSide(celestial), fy = garden.cachedMeadow.farY, night = 1 - celestial.daylight;
  const { mirror: m, side } = shape, { at, pick } = choicesOf(shape.land, 0x6c62272e), crop = pick(3), wet = crop === 1;
  const [k1, k2, k3] = [at(0.8, 0, 6), at(2.1, 0, 6), at(4, 0, 6)], tall = at(56, 46, 66), low = at(32, 24, 42), spur = at(9, 6, 11);

  // The steps climb on both sides, higher on one of them, and leave the view behind the tree open.
  const top: Line = (x) => {
    const away = (x - HERO_X) * side, far = Math.max(0, Math.abs(away) - 12) / 105, up = far < 1 ? far * far * (3 - 2 * far) : 1 + Math.min(0.25, (far - 1) * 0.2);
    return fy + 8 - up * (away < 0 ? tall : low) - 3.4 * Math.sin(x * 0.045 + k1) * Math.min(1, far * 2) - 1.3 * Math.sin(x * 0.11 + k2);
  };
  const [wood, woodFresh, woodLit] = woodColors(garden).map((color) => tint(color, 0.9)), crest = lerpColor(tint(p.farTree), wood, 0.5);
  // A dark wood stands on the crest, half in the haze.
  treeline(farHillsG, rng, { from: -190, to: W + 190, step: 5, size: 12, yAt: (x) => top(x) - 2, colors: [lerpColor(crest, haze, 0.42), lerpColor(crest, haze, 0.3)], sun, alpha: 0.85 });
  treeline(farHillsG, rng, { from: -190, to: W + 190, step: 6, size: 9, yAt: (x) => top(x) + 1, colors: [crest, lerpColor(crest, woodFresh, 0.4)], lit: lerpColor(crest, haze, 0.5), firs: inBloom(garden) ? crest : undefined, sun, alpha: 0.95 });

  const steps = 15, floor = 191, sky = sampleSky(bandColors, 0.7);
  const [deep, field, bright] = RICE[crop].map((color) => lerpColor(wet ? lerpColor(tint(color, 0.7), sky, 0.55) : tint(color, 0.88), tint(0x94845a, 0.85), wilt * 0.6));
  const bank = lerpColor(tint(wet ? 0x5f7040 : 0x6d7a35, 0.9), tint(0x7d6a44, 0.9), crop === 0 ? 0.35 : 0.1), rim = tint(wet ? 0xb9c77a : 0xe9e59a, 0.82), stem = lerpColor(deep, tint(0x4b5a22, 0.9), 0.3);
  /** The front edge of a step. It follows the hill and goes round its spurs, like the lines on a map. */
  const edge = (i: number): Line => (x) => {
    const t = i / steps, from = top(x) + 2;
    return from + (floor - from) * t ** 1.12 + (spur * Math.sin(x * 0.058 + k3) + spur * 0.45 * Math.sin(x * 0.121 + k1) + 1.2 * Math.sin(x * 0.19 + i * 0.9)) * Math.sin(t * Math.PI) ** 0.8 * 0.62;
  };
  for (let i = 0; i < steps; i++) {
    const t = i / steps, g = t < 0.3 ? farHillsG : midHillsG, yAt = edge(i), next = edge(i + 1), fade = Math.max(0, 0.3 - t * 0.6), high = 1 + t * 2;
    const shown = (color: number) => lerpColor(color, haze, fade);
    // The wall of the step above, with its grassy rim in the light, and the field at its foot.
    range(g, yAt, shown(bank), 1, -high, 250);
    range(g, yAt, shown(lerpColor(bank, 0x2b3320, 0.35)), 0.5, -high * 0.35, 250);
    range(g, yAt, shown(field), 1, 0, 250);
    for (let x = -215 + rng() * 40; x < W + 200; x += 26 + rng() * 60) {
      const long = 20 + rng() * 52, color = rng() < 0.5 ? deep : bright, line: number[] = [], under: number[] = [];
      for (let k = 0; k <= 5; k++) { const px = x + (long * k) / 5; line.push(px, yAt(px)); under.unshift(px, next(px) - high * 0.8); }
      g.poly([...line, ...under]).fill({ color: shown(color), alpha: 0.26 + rng() * 0.2 });
    }
    // Rice in rows. In the water there are only its first shoots, and the sky.
    for (let n = 0; n < (wet ? 70 : 150); n++) {
      const x = -140 + rng() * (W + 280), part = rng(), y = yAt(x) + (next(x) - high - yAt(x)) * part, size = 0.5 + t * 1.5;
      if (wet && n % 3) g.ellipse(x, y, 2 + rng() * 5 * (0.5 + t), 0.2 + t * 0.2).fill({ color: shown(lerpColor(bright, 0xffffff, 0.3 * celestial.daylight)), alpha: 0.5 });
      else g.poly([x - 0.25 * size, y, x + (rng() - 0.4) * size, y - 1.5 * size, x + 0.25 * size, y]).fill({ color: shown(wet ? tint(0x7fb24a, 0.85) : rng() < 0.4 ? stem : bright), alpha: 0.75 });
    }
    // The rim of the field, just before it drops to the next one.
    for (const [dy, alpha] of [[-high - 0.25, 0.85], [-high + 0.35, 0.35]] as const) {
      g.moveTo(-220, next(-220) + dy);
      for (let x = -214; x <= W + 220; x += 6) g.lineTo(x, next(x) + dy);
      g.stroke({ color: shown(rim), width: 0.35 + t * 0.5, alpha: alpha * (0.45 + celestial.daylight * 0.55) });
    }
  }
  hazeUnder(farHillsG, (x) => top(x) + 4, haze, 0.03, 0, 3, 175);

  // Houses on the steps, each with a few trees, and people in straw hats at work.
  const house = { wood: tint(0x5b4330, 0.9), roof: tint(0x8d7247, 0.9), lit: tint(0xf0dcae, 0.8), night };
  for (const [plain, step, size] of [[at(104, 92, 122), 9, 0.9], [at(252, 236, 264), 8, 0.74], [at(44, 20, 66), 6, 0.8]] as const) {
    const x = m(plain), y = edge(step)(x) + 1.5;
    treeline(midHillsG, rng, { from: x - 13 * size, to: x + 15 * size, step: 7, size: 13 * size, yAt: () => y - 2, colors: [wood, woodFresh], lit: woodLit, sun, alpha: 1 });
    stiltHouse(midHillsG, x, y, size, house);
  }
  const straw = tint(0xf1deb0, 0.75), cloth = [tint(0x3d4f86, 0.85), tint(0xa83f4b, 0.85), tint(0x3f6d5c, 0.85)];
  for (let i = 0; i < 4 && night < 0.75; i++) {
    const x = m(i % 2 ? 222 + rng() * 56 : 74 + rng() * 54), step = 10 + Math.floor(rng() * 3), y = edge(step)(x) + 2.4, s = 0.55 + step * 0.05;
    midHillsG.poly([x - 1.1 * s, y, x - 0.8 * s, y - 4 * s, x + 0.8 * s, y - 4 * s, x + 1.1 * s, y]).fill(cloth[i % 3]).poly([x - 2.1 * s, y - 3.9 * s, x, y - 5.9 * s, x + 2.1 * s, y - 3.9 * s]).fill(straw);
  }
  // Morning mist lies in the folds.
  for (let i = 0; i < 5; i++) {
    const x = m(at(40, -20, 110) + i * 70), y = edge(3 + (i % 3))(x);
    for (const part of [1, 0.78, 0.56, 0.34]) midHillsG.ellipse(x, y, 42 * part, 3.4 * part).fill({ color: lerpColor(haze, 0xffffff, 0.35 * celestial.daylight), alpha: 0.08 });
  }
  return frontMeadow(garden, celestial, light);
}

export type Rock = { rock: number; lit: number; dark: number; green: number; greenLit: number; shade: number };

/** The limestone and the woods on it. `fog`: how much of it is lost in the air. */
export function rockColors({ currentHorizonColor: haze, shape }: Garden, { tint }: SkyLight) {
  const deep = tint(0x2a8a80, 0.82), autumn = shape.woods === 1;
  return (fog: number): Rock => {
    const veil = (color: number) => lerpColor(color, lerpColor(haze, tint(0x8fb3c4, 0.8), 0.35), fog);
    return { rock: veil(tint(0x8b9490, 0.86)), lit: veil(tint(0xe3dcc6, 0.82)), dark: veil(tint(0x46545a, 0.9)), green: veil(tint(autumn ? 0x8a6a35 : 0x3d6b44, 0.9)), greenLit: veil(tint(autumn ? 0xd8a24a : 0x86ad58, 0.86)), shade: lerpColor(deep, tint(0x2f4f4c, 0.9), 0.5) };
  };
}

/** A tower of limestone that stands in the water: steep grey walls with streaks, woods on its head and on its ledges. */
export function karst(g: Graphics, rng: () => number, x: number, base: number, wide: number, high: number, c: Rock, sun: number, mirrored: number) {
  const levels = 9, lean = (rng() - 0.5) * 0.16 * high, left: [number, number][] = [], right: [number, number][] = [];
  for (let i = 0; i <= levels; i++) {
    const t = i / levels, half = (wide / 2) * (1 - 0.34 * t ** 2.6) * (i === 0 ? 0.9 : 1), y = base - t * high;
    left.push([x + lean * t - half * (0.93 + rng() * 0.14), y]);
    right.push([x + lean * t + half * (0.93 + rng() * 0.14), y + (rng() - 0.5) * 2]);
  }
  const flat = (points: [number, number][]) => points.flat(), headX = x + lean, headY = base - high, headHalf = (right[levels][0] - left[levels][0]) / 2;
  const dome: [number, number][] = [0.16, 0.34, 0.5, 0.66, 0.84].map((t) => [left[levels][0] + 2 * headHalf * t, headY - Math.sin(t * Math.PI) * headHalf * (0.46 + rng() * 0.16)]);
  if (mirrored > 0) {
    const down = (points: [number, number][]) => points.map(([px, py]): [number, number] => [px + Math.sin(py * 0.7) * 0.8, base + (base - py) * 0.42]);
    g.poly([...flat(down(left)), ...flat(down(dome)), ...flat(down(right).reverse())]).fill({ color: c.shade, alpha: mirrored });
  }
  g.poly([...flat(left), ...flat(dome), ...flat([...right].reverse())]).fill(c.rock);
  // One wall lies in the sun. Cracks run down between the walls.
  const split = Array.from({ length: levels + 1 }, (_, i): [number, number] => [x + lean * (i / levels) + sun * wide * (0.1 + 0.08 * Math.sin(i * 1.9 + x)), base - (i / levels) * high]);
  const [sunny, shady] = sun < 0 ? [left, right] : [right, left];
  g.poly([...flat(sunny), ...flat([...split].reverse())]).fill({ color: c.lit, alpha: 0.5 }).poly([...flat(shady), ...flat([...split].reverse())]).fill({ color: c.dark, alpha: 0.3 });
  for (let i = 0; i < 5 + wide / 2.4; i++) {
    const u = rng() * 1.7 - 0.85, from = rng() * 0.45, to = Math.min(0.97, from + 0.2 + rng() * 0.5), wall = u * sun > 0.15;
    const px = (t: number) => x + lean * t + u * (wide / 2) * (1 - 0.34 * t ** 2.6) + Math.sin(t * 14 + i) * 0.5, thick = 0.3 + (rng() * wide) / 46;
    g.poly([px(from), base - from * high, px((from + to) / 2) - thick, base - ((from + to) / 2) * high, px(to), base - to * high, px((from + to) / 2) + thick, base - ((from + to) / 2) * high]).fill({ color: wall && i % 2 ? c.lit : c.dark, alpha: 0.42 });
  }
  // The sea has eaten into the foot.
  g.poly([...left[0], x - wide * 0.47, base - high * 0.045, x + wide * 0.47, base - high * 0.045, ...right[0]]).fill({ color: c.dark, alpha: 0.6 });
  const bush = (bx: number, by: number, r: number) => {
    for (const [dx, dy, s] of [[0, 0, 1], [-0.7, 0.25, 0.7], [0.72, 0.22, 0.72]] as const) leafClump(g, bx + dx * r, by + dy * r, r * s, bx + dx);
    g.fill(c.green);
    for (const [dx, dy, s] of [[0.1, -0.3, 0.62], [0.55, 0, 0.42], [-0.45, 0, 0.4]] as const) leafClump(g, bx + (dx + sun * 0.16) * r, by + dy * r, r * s, by + dx, 0.75);
    g.fill({ color: c.greenLit, alpha: 0.5 });
  };
  const size = 1 + wide * 0.045;
  for (let i = 0; i < 6 + wide / 2.6; i++) {
    const t = 0.25 + rng() * 0.62, u = (rng() * 2 - 1) * 0.86;
    bush(x + lean * t + u * (wide / 2) * (1 - 0.34 * t ** 2.6), base - t * high, size * (0.4 + rng() * 0.5));
  }
  const crown = Math.ceil(headHalf / size) + 2;
  for (let i = 0; i <= crown * 2; i++) {
    const t = i / (crown * 2), px = headX + (t * 2 - 1) * headHalf * 0.94;
    bush(px, headY - Math.sin(t * Math.PI) * headHalf * 0.5 + 0.6 + rng(), size * (0.65 + rng() * 0.5));
  }
}

/** A junk with ribbed sails the color of rust. */
export function junk(g: Graphics, x: number, y: number, s: number, way: number, colors: { hull: number; sail: number; sailLit: number; rib: number; shade: number }, night: number) {
  const px = (dx: number) => x + dx * s * way;
  g.ellipse(x, y + 2.4 * s, 13 * s, 1.1 * s).fill({ color: colors.shade, alpha: 0.5 });
  for (const [mast, foot, tall, wide] of [[-4.6, -1.2, 15, 7], [3.2, -1.4, 19, 9]] as const) {
    g.rect(px(mast) - 0.25 * s, y - tall * s, 0.5 * s, tall * s).fill(colors.rib)
      .moveTo(px(mast - wide * 0.3), y + foot * s).lineTo(px(mast - wide * 0.24), y - tall * 0.92 * s).quadraticCurveTo(px(mast + wide * 0.5), y - tall * 1.02 * s, px(mast + wide * 0.62), y - tall * 0.62 * s).quadraticCurveTo(px(mast + wide * 0.82), y - tall * 0.3 * s, px(mast + wide * 0.6), y + foot * s).closePath().fill(colors.sail)
      .poly([px(mast - wide * 0.3), y + foot * s, px(mast - wide * 0.24), y - tall * 0.92 * s, px(mast + wide * 0.16), y - tall * 0.95 * s, px(mast + wide * 0.1), y + foot * s]).fill({ color: colors.sailLit, alpha: 0.45 });
    for (let i = 1; i < 6; i++) g.moveTo(px(mast - wide * 0.28), y + (foot - (tall * 0.9 + foot) * (i / 6)) * s).lineTo(px(mast + wide * (0.72 - i * 0.03)), y + (foot - (tall * 0.84 + foot) * (i / 6)) * s).stroke({ color: colors.rib, width: 0.28 * s, alpha: 0.8 });
  }
  g.moveTo(px(-11), y - 1.4 * s).quadraticCurveTo(px(-8), y + 2.6 * s, px(0), y + 2.5 * s).quadraticCurveTo(px(9), y + 2.5 * s, px(12), y - 2.2 * s).quadraticCurveTo(px(1), y + 0.8 * s, px(-11), y - 1.4 * s).closePath().fill(colors.hull)
    .moveTo(px(-11), y - 1.4 * s).quadraticCurveTo(px(1), y + 0.8 * s, px(12), y - 2.2 * s).stroke({ color: colors.sailLit, width: 0.4 * s, alpha: 0.8 });
  g.circle(px(-9), y - 2.4 * s, 0.7 * s).fill({ color: 0xfde08a, alpha: 0.3 + night * 0.7 });
  if (night > 0) softGlow(g, px(-9), y - 2.4 * s, 6.4 * s, 0xfde68a, night * 0.3);
}

export function drawBay(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG, palette: p, currentHorizonColor: haze, shape } = garden, { tint, bandColors } = light;
  const rng = randomOf(garden, 0x38b60a5f), sun = sunSide(celestial), top = garden.cachedMeadow.farY + 9, night = 1 - celestial.daylight;
  const { mirror: m, land } = shape, { at, pick } = choicesOf(land, 0x7f4a7c15), stones = stoneColors(garden, light);
  const sky = sampleSky(bandColors, 0.72), far = lerpColor(tint(0x86c7bd, 0.72), sky, 0.5), deep = tint(0x2a8a80, 0.82);

  const colors = rockColors(garden, light);
  // Row behind row the towers get paler, until the last ones are only shadows in the haze.
  const clear = (x: number) => Math.min(1, 0.4 + Math.max(0, Math.abs(x - HERO_X) - 14) / 70);
  for (const [fog, step, wide, high, base] of [[0.7, 20, 23, 44, 0], [0.46, 34, 27, 56, 1]] as const) {
    for (let x = -200 + rng() * step; x < W + 200; x += step * (0.65 + rng() * 0.8)) karst(farHillsG, rng, x, top + base, wide * (0.65 + rng() * 0.7), high * (0.5 + rng() * 0.75) * clear(x), colors(fog), sun, 0);
    hazeUnder(farHillsG, () => top, haze, 0.07, -15, 2.4, top + 2);
  }
  water(midHillsG, rng, { top, floor: 200, far, near: (t) => lerpColor(far, deep, t ** 0.7), glint: lerpColor(sky, 0xffffff, 0.4 * celestial.daylight) });
  glitter(midHillsG, rng, celestial.x, top, 182, celestial.kind === "sun" ? p.sunCore : p.sunHalo, 0.5);

  // The great ones on both sides, where the grown trees stand at their feet on a little green shore.
  const { left, right } = shape.headlands;
  const great = [[-50, 5, 66, 92, 0.16], [14, 3, 52, 82, 0.2], [66, 2, 42, 70, 0.22], [100, 4, 30, 46, 0.12], [126, 2, 15, 22, 0.24], [236, 2, 18, 27, 0.26], [262, 3, 34, 58, 0.18], [300, 3, 50, 84, 0.18], [356, 5, 54, 78, 0.16], [416, 7, 60, 88, 0.12]] as const;
  for (const [plain, dy, wide, high, fog] of great) karst(midHillsG, rng, m(plain + at(0, -7, 7)), top + dy, wide * at(1, 0.78, 1.18), high * at(1, 0.62, 1.16), colors(fog), sun, 0.2);
  for (const { xMin, xMax, topOffset } of [left, right]) {
    const from = xMin - (xMin < HERO_X ? 60 : 0), to = xMax + (xMin < HERO_X ? 0 : 60), y = garden.cachedMeadow.farY + topOffset + 7, half = (to - from) / 2 + 5;
    for (const part of [1.04, 0.98]) midHillsG.ellipse((from + to) / 2, y + 2.6, half * part, 3.4 * part).fill({ color: part > 1 ? lerpColor(far, 0xffffff, 0.35 * celestial.daylight) : tint(0xdcc992, 0.85), alpha: part > 1 ? 0.5 : 1 });
    midHillsG.ellipse((from + to) / 2, y + 1.2, half * 0.95, 3).fill(tint(p.midHill, 0.9)).ellipse((from + to) / 2, y + 0.3, half * 0.9, 1.7).fill({ color: tint(0xd9dc84, 0.85), alpha: 0.35 });
  }

  // Junks under sail, and a floating village with lanterns.
  const hull = tint(0x5d3f2c, 0.86), rib = tint(0x4a2b20, 0.88), sails = [[0xb5532f, 0xe39156], [0xa8432f, 0xd9785a], [0xd9a24a, 0xf3d08a]] as const;
  const boats = 1 + pick(3) + Number(!land);
  for (let i = 0; i < boats; i++) {
    const [sail, sailLit] = sails[(pick(3) + i) % 3].map((color) => tint(color, 0.8)), x = [at(228, 212, 246), at(128, 112, 142), at(196, 158, 200)][i], y = top + [16, 8, 4][i], s = [0.98, 0.6, 0.42][i];
    junk(midHillsG, m(x), y, s, i % 2 ? 1 : -1, { hull, sail, sailLit, rib, shade: lerpColor(deep, hull, 0.5) }, night);
  }
  for (const dx of [0, 17, 33]) {
    const x = m(at(104, 92, 122) + dx), y = top + 22 + (dx % 4) * 0.5, roof = tint([0x3f7f8c, 0xb4573f, 0x6f8f4a][(dx + land) % 3], 0.82);
    midHillsG.ellipse(x, y + 1.5, 8, 0.9).fill({ color: lerpColor(deep, hull, 0.5), alpha: 0.5 }).rect(x - 6.5, y, 13, 1.1).fill(hull).rect(x - 4, y - 4, 8, 4).fill(tint(0xd8c39a, 0.82)).poly([x - 5.6, y - 3.8, x - 3.6, y - 6.8, x + 3.6, y - 6.8, x + 5.6, y - 3.8]).fill(roof).rect(x - 1, y - 3, 1.8, 1.8).fill({ color: 0xfde08a, alpha: 0.35 + night * 0.65 });
    if (night > 0) softGlow(midHillsG, x, y - 2, 8, 0xfde68a, night * 0.24);
    midHillsG.ellipse(x, y + 5, 1.1, 3).fill({ color: 0xfde68a, alpha: night * 0.18 });
  }

  const ground = frontMeadow(garden, celestial, light);
  for (const [x, dy, r] of [[-64, 8, 18], [-30, 5, 11], [72, 4, 5], [84, 5, 3], [280, 4, 4.6], [293, 5, 3], [366, 6, 12], [404, 9, 20]] as const) boulder(meadowG, m(x + at(0, -10, 10)), shape.meadow(x) + dy, r * at(1, 0.75, 1.3), stones, sun);
  return ground;
}
