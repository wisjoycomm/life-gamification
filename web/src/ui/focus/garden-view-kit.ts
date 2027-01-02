/** What the scenes of the further views are made with. Each of them is a picture of its own behind two green banks. */
import { frontMeadow, randomOf, stoneColors, sunSide } from "./garden-biomes";
import { glitter, grassySlope, leafClump, range, roundHill, treeline, water, type StoneColors } from "./garden-land";
import { softGlow } from "./garden-shapes";
import { clamp, lerpColor, sampleSky } from "./garden-palette";
import type { CelestialState } from "./garden-pcg";
import { choicesOf, type Line } from "./garden-place";
import { HERO_X, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import type { Graphics } from "pixi.js";

export const soft = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

export function viewKit(garden: Garden, celestial: CelestialState, light: SkyLight, salt: number) {
  const { farHillsG: far, midHillsG: mid, palette: p, currentHorizonColor: haze, shape } = garden, { tint, bandColors } = light, { daylight } = celestial;
  const rng = randomOf(garden, salt), sun = sunSide(celestial), { at, often, pick } = choicesOf(shape.land, salt ^ 0x5851f42d);
  const later: (() => void)[] = [];
  return {
    /** What stands on the banks is drawn when they are there. */
    later, onBanks: (draw: () => void) => void later.push(draw),
    garden, celestial, light, far, mid, p, haze, shape, tint, rng, sun, at, often, pick, day: daylight, night: 1 - daylight, m: shape.mirror, side: shape.side,
    stones: stoneColors(garden, light) as StoneColors,
    sky: (t: number) => sampleSky(bandColors, t),
    /** A color of the daytime under this light, `fog` of it lost in the air. */
    c: (color: number, fog = 0, strength = 0.85) => lerpColor(tint(color, strength), haze, fog),
    white: lerpColor(0xffffff, 0xaebbe0, (1 - daylight) * 0.75),
  };
}
export type Kit = ReturnType<typeof viewKit>;
/** Draws everything between the mountains and the banks, and returns the line on which the flags of SOUL stand. */
export type Scene = (kit: Kit) => Line;

/** The two banks beside the tree, where the grown trees stand, and the meadow in front. Returns the color of the ground. */
export function banks(kit: Kit, { edge, green = kit.tint(kit.p.midHill, 0.9), light = 0xd9dc84, blade = 0xb9c766 }: { edge?: number; green?: number; light?: number; blade?: number } = {}) {
  const { garden, mid, rng, tint, p, day, shape: { bank } } = kit;
  if (edge !== undefined) range(mid, (x) => bank(x) - 0.7, edge, 1, 0, 240);
  const line: Line = (x) => bank(x) + (edge === undefined ? 0 : 1);
  range(mid, line, green, 1, 0, 240);
  roundHill(mid, line, tint(light), tint(p.meadowShadow), 0.35 + day * 0.5);
  grassySlope(mid, rng, line, tint(blade), tint(p.meadowShadow));
  for (const draw of kit.later) draw();
  return frontMeadow(garden, kit.celestial, kit.light);
}

/** A sea or a lake with the way of the light on it. The colors are those of a clear noon. */
export function openWater(kit: Kit, top: number, floor: number, shallow: number, deep: number, way = 0.5) {
  const { mid, rng, tint, sky, white, celestial, p, day } = kit, far = lerpColor(tint(shallow, 0.75), sky(0.72), 0.5), near = lerpColor(tint(deep, 0.82), sky(0.35), 0.22);
  water(mid, rng, { top, floor, far, near: (t) => lerpColor(far, near, t ** 0.8), glint: lerpColor(sky(0.75), white, 0.4 * day) });
  mid.rect(-220, top - 0.4, W + 440, 1.3).fill({ color: kit.haze, alpha: 0.45 });
  glitter(mid, rng, celestial.x, top, Math.min(floor, 182), celestial.kind === "sun" ? p.sunCore : p.sunHalo, way);
  return { far, near };
}

/** A shore upside down in the water, drawn out by the ripples. */
export function mirrored(g: Graphics, top: number, line: Line, long: number, color: number, alpha: number) {
  const low: number[] = [];
  for (let x = W + 220; x >= -220; x -= 3) low.push(x, top + Math.max(0, top - line(x)) * long * (0.86 + 0.14 * Math.sin(x * 0.9) + 0.1 * Math.sin(x * 0.37)));
  g.poly([-220, top, W + 220, top, ...low]).fill({ color, alpha });
}

/** Rock of a high mountain: each face between two points of its ridge has its own light. */
export function massif({ sun, stones: { lit, dark } }: Kit, g: Graphics, line: Line, rock: number, floor: number, strength = 1) {
  range(g, line, rock, 1, 0, floor);
  for (let x = -218; x < W + 220; x += 4) {
    const a = line(x), b = line(x + 4), up = (a - b) * -sun, long = clamp((floor - a) * 0.4, 6, 30);
    g.poly([x, a, x + 4, b, x + 10, b + long * 0.9, x + 5, a + long]).fill({ color: up > 0 ? lit : dark, alpha: clamp(Math.abs(up) * 0.1, 0, 0.34) * strength });
  }
}

/** Cliffs that fall straight into the sea, one behind the other: [x of the edge, height, how far away]. The land lies on the `way` side of the edge. */
export function seaCliffs(kit: Kit, sea: number, walls: readonly (readonly [x: number, high: number, fog: number, foot: number])[], way: number, [stone, sunny, shadow, green]: readonly [number, number, number, number] = [0x6d665c, 0xc9b48f, 0x35383e, kit.p.midHill]) {
  const { mid, rng, c, sun, white } = kit;
  for (const [x, high, fog, foot] of walls) {
    const base = sea + foot, rock = c(stone, fog), lit = c(sunny, fog), dark = c(shadow, fog), grass = c(green, fog, 0.9), fresh = c(0xcdd680, fog);
    const top: Line = (px) => { const away = (px - x) * way; return base - high * (1 + 0.1 * soft(away / (high * 1.6)) + 0.03 * Math.sin(px * 0.09 + high)) ; };
    const steps = 14, edge = Array.from({ length: steps + 1 }, (_, i): [number, number] => [x - way * ((i / steps) ** 2 * high * 0.16 + (rng() - 0.5) * high * 0.035 + (i % 4 === 0 ? high * 0.02 : 0)), base - high * (1 - i / steps)]);
    const end = way > 0 ? W + 220 : -220, crest: number[] = [];
    for (let px = end; (px - x) * way > 0; px -= way * 7) crest.push(px, top(px));
    mid.poly([...crest, ...edge.flat(), end, base]).fill(rock);
    // The wall turns away from the sea in folds: some of them stand in the light.
    const fold = high * 0.2;
    for (let i = 0, px = x; i < 26 && (px - x) * way < 330; i++) {
      const wide = fold * (0.5 + rng() * 1.1), from = top(px) + high * 0.05, next = px + way * wide, bright = i % 2 === (sun * way < 0 ? 0 : 1);
      mid.poly([px, from, next, top(next) + high * 0.05, next - way * wide * 0.3, base, px - way * (i ? wide * 0.3 : high * 0.1), base]).fill({ color: bright ? lit : dark, alpha: bright ? 0.2 + rng() * 0.16 : 0.24 + rng() * 0.16 });
      px = next;
    }
    // Layer on layer of old stone.
    for (let t = 0.1; t < 0.97; t += 0.05 + rng() * 0.05) {
      const y = (px: number) => top(px) + high * t + Math.sin(px * 0.11 + t * 30) * high * 0.006, thick = high * (0.004 + rng() * 0.014), line: number[] = [], under: number[] = [];
      for (let px = x - way * t * t * high * 0.14; (px - x) * way < 330; px += way * 9) { line.push(px, y(px)); under.unshift(px, y(px) + thick * (0.5 + 0.5 * Math.sin(px * 0.3 + t * 9))); }
      mid.poly([...line, ...under]).fill({ color: rng() < 0.35 ? lit : dark, alpha: 0.34 });
    }
    // Grass hangs over the edge.
    const turf: number[] = [], low: number[] = [];
    for (let px = x - way * high * 0.015; (px - x) * way < 395; px += way * 4) { turf.push(px, top(px) - high * 0.012); low.unshift(px, top(px) + high * (0.05 + 0.035 * Math.abs(Math.sin(px * 0.31)))); }
    mid.poly([...turf, ...low]).fill(grass);
    mid.poly([...turf, ...turf.flatMap((_, i) => (i % 2 ? [] : [turf[turf.length - 2 - i], turf[turf.length - 1 - i] + high * 0.022]))]).fill({ color: fresh, alpha: 0.55 });
    surf(mid, rng, x - way * high * 0.26, x + way * 330, base, white, 0.5 * (1 - fog));
  }
}

/** White water where the sea meets rock. */
export function surf(g: Graphics, rng: () => number, from: number, to: number, y: number, white: number, alpha: number) {
  const [left, right] = from < to ? [from, to] : [to, from];
  for (let x = left; x < right; x += 2 + rng() * 5) g.ellipse(x, y + (rng() - 0.3) * 1.6, 2 + rng() * 5, 0.35 + rng() * 0.8).fill({ color: white, alpha: alpha * (0.3 + rng() * 0.6) });
}

/** A rock in the sea with a wood on it. */
export function islet(kit: Kit, x: number, y: number, wide: number, trees: number, fog = 0) {
  const { mid, rng, c, sun, white } = kit, wood = c(0x2f5f4a, fog), shade = c(0x1f4a4f, fog), stone = c(0x9a9488, fog);
  for (const part of [1, 0.72, 0.44]) mid.ellipse(x, y + trees * 0.3 * part, wide * 0.86 * part, trees * 0.5 * part).fill({ color: shade, alpha: 0.13 });
  const rim = Array.from({ length: 13 }, (_, i) => [x - wide + (wide * 2 * i) / 12, y - Math.sin((i / 12) * Math.PI) ** 0.6 * wide * (0.1 + 0.05 * rng()) - 0.3]).flat();
  mid.poly([...rim, x + wide * 0.9, y + 0.7, x - wide * 0.9, y + 0.7]).fill(stone).ellipse(x - sun * wide * 0.2, y + 0.2, wide * 0.7, 0.6).fill({ color: c(0x4c4a48, fog), alpha: 0.35 });
  mid.ellipse(x, y - wide * 0.1, wide * 0.84, wide * 0.08 + 0.5).fill(c(0x6f8a4a, fog));
  treeline(mid, rng, { from: x - wide * 0.66, to: x + wide * 0.66, step: trees * 0.36, size: trees, yAt: (px) => y - wide * 0.07 - 1.6 + Math.abs(px - x) * 0.04, colors: [wood, c(0x3d7355, fog)], lit: c(0x9dbb7c, fog), sun, alpha: 1, pines: 0.8 });
  mid.rect(x - wide * 1.05, y + 0.6, wide * 2.1, 0.35).fill({ color: white, alpha: 0.35 * (1 - fog) });
}

/** A house with a pitched roof and lit windows. `beams`: timber in the walls. */
export function house({ mid, c, sun, night, stones: { dark } }: Kit, x: number, y: number, s: number, { wall, roof, beams = false, chimney = true, fog = 0 }: { wall: number; roof: number; beams?: boolean; chimney?: boolean; fog?: number }) {
  const w = 7 * s, h = 6.4 * s, paint = c(wall, fog), tile = c(roof, fog), wood = c(0x6a4a35, fog), lamp = lerpColor(c(0x59636b, fog), 0xffdc8a, 0.25 + night * 0.75);
  mid.ellipse(x - sun * s, y + 0.3 * s, w * 1.15, s).fill({ color: dark, alpha: 0.3 }).rect(x - w, y - h, w * 2, h).fill(paint);
  mid.rect(sun < 0 ? x + w * 0.3 : x - w, y - h, w * 0.7, h).fill({ color: dark, alpha: 0.16 });
  if (beams) for (const dx of [-0.98, -0.5, 0, 0.5, 0.9]) mid.rect(x + dx * w, y - h, 0.5 * s, h).fill(wood);
  if (beams) mid.rect(x - w, y - h * 0.5, w * 2, 0.45 * s).fill(wood);
  for (const dx of [-0.72, -0.18, 0.36]) mid.rect(x + dx * w, y - h * 0.84, 1.5 * s, 1.7 * s).fill(lamp);
  mid.rect(x + 0.62 * w, y - h * 0.46, 1.5 * s, h * 0.46).fill(wood);
  mid.poly([x - w * 1.16, y - h * 0.94, x - w * 0.82, y - h * 1.72, x + w * 0.82, y - h * 1.72, x + w * 1.16, y - h * 0.94]).fill(tile)
    .poly([x - w * 1.16, y - h * 0.94, x - w * 0.82, y - h * 1.72, x - w * 0.5, y - h * 1.72, x - w * 0.72, y - h * 0.94]).fill({ color: sun < 0 ? c(0xffe3b8, fog) : dark, alpha: 0.2 });
  for (let i = 1; i < 4; i++) mid.rect(x - w * (1.14 - i * 0.075), y - h * (0.94 + i * 0.2), w * (2.28 - i * 0.15), 0.25 * s).fill({ color: dark, alpha: 0.24 });
  if (chimney) mid.rect(x + 0.3 * w, y - h * 2, 1.2 * s, h * 0.45).fill(c(0x8a6f60, fog));
  if (night > 0) softGlow(mid, x, y - h * 0.6, 9 * s, 0xfde68a, night * 0.2 * (1 - fog));
}

/** Smoke that rises from a roof and comes apart. */
export function smoke({ mid, white, haze }: Kit, x: number, y: number, s: number) {
  for (let i = 0; i < 9; i++) mid.ellipse(x + Math.sin(i * 0.8) * s * 0.5 + i * i * 0.16 * s, y - i * 2.3 * s, (0.8 + i * 0.42) * s, (0.9 + i * 0.3) * s).fill({ color: lerpColor(haze, white, 0.5), alpha: 0.26 * (1 - i / 10) });
}

/** Low shrubs, heather or flowers in clumps, between two lines. */
export function shrubs({ mid, rng, sun }: Kit, count: number, from: number, to: number, yAt: Line, deep: number, size: number, color: number, lit: number) {
  for (let i = 0; i < count; i++) {
    const t = rng(), x = from + rng() * (to - from), y = yAt(x) + t * deep, r = size * (0.5 + t * 0.6) * (0.7 + rng() * 0.6);
    leafClump(mid, x, y - r * 0.4, r, i, 0.62).fill(color);
    leafClump(mid, x + sun * r * 0.2, y - r * 0.56, r * 0.66, i + 3, 0.6).fill({ color: lit, alpha: 0.5 });
  }
}

/** The middle of the picture, where the tree stands, is left free: 0 there and 1 at the sides. */
export const beside = (x: number, from = 30, to = 90) => soft((Math.abs(x - HERO_X) - from) / (to - from));
