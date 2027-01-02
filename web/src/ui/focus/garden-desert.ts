/** The edge of the Sahara from four places: a sea of dunes, an oasis, a village of earth and a plain of dark stones. */
import { randomOf, stoneColors, sunSide } from "./garden-biomes";
import { boulder, glitter, hazeUnder, palm, range, reeds, sunnyEdge } from "./garden-land";
import { softGlow } from "./garden-shapes";
import { clamp, lerpColor, sampleSky } from "./garden-palette";
import type { CelestialState } from "./garden-pcg";
import { choicesOf, viewOf, type Line } from "./garden-place";
import { HERO_X, placeOf, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import type { Graphics } from "pixi.js";

/** How far the plain of sand behind the tree reaches up. */
export const PLAIN = 158;
/** The water of the oasis: a pool that gets narrow at both ends. */
export const POOL = { y: 166, high: 5.6, wide: 104 } as const;
const soft = (t: number) => t * t * (3 - 2 * t);

type Dune = { x: number; top: number; left: number; right: number; lean: number };
type SandColors = { lit: number; sand: number; shade: number; deep: number };

/** How high a dune stands over its foot: 0 at both ends, 1 at its top. The side away from the wind is the steep one. */
const rise = ({ x, left, right }: Dune, at: number) => at <= x ? soft(clamp((at - left) / (x - left), 0, 1)) ** 0.92 : Math.pow(clamp((right - at) / (right - x), 0, 1), 1.5);
const ridgeOf = (dune: Dune, foot: number): Line => (x) => foot - (foot - dune.top) * rise(dune, x);

/** One dune: a bright slope, and behind its sharp, winding crest a side in the shade. */
function drawDune(g: Graphics, rng: () => number, dune: Dune, foot: number, { lit, sand, shade, deep }: SandColors, sun: number, alpha = 1) {
  const { x: px, top, left, right, lean } = dune, high = foot - top, ridge = ridgeOf(dune, foot), steps = 46;
  const outline: number[] = [];
  for (let i = 0; i <= steps; i++) { const x = left + (right - left) * (i / steps); outline.push(x, ridge(x)); }
  g.poly([...outline, right, foot, left, foot]).fill({ color: sand, alpha });
  // The crest comes down toward the viewer in a long S.
  const endX = px + lean, crest = (t: number) => px + lean * (t * t * 1.15 - 0.15 * t) + Math.sin(t * 5.4) * high * 0.13 * (1 - t * 0.5);
  const line: [number, number][] = Array.from({ length: 21 }, (_, i) => [crest(i / 20), top + high * (i / 20) ** 1.12 + 0.2]);
  const right2: number[] = [], left2: number[] = [];
  for (let i = 0; i <= 24; i++) { const x = right + (px - right) * (i / 24); right2.push(x, ridge(x)); }
  for (let i = 0; i <= 24; i++) { const x = left + (px - left) * (i / 24); left2.push(x, ridge(x)); }
  const flat = line.flat(), shadeRight = sun < 0;
  const far = shadeRight ? [...flat, endX, foot + 1.5, right, foot, ...right2] : [...flat, endX, foot + 1.5, left, foot, ...left2];
  const near = shadeRight ? [...flat, endX, foot + 1.5, left, foot, ...left2] : [...flat, endX, foot + 1.5, right, foot, ...right2];
  g.poly(near).fill({ color: lit, alpha: 0.42 * alpha });
  g.poly(far).fill({ color: shade, alpha: 0.82 * alpha });
  const under = (x: number, y: number) => [x, Math.max(y, ridge(x))];
  // The shade is deepest right under the crest, and the light strongest on it.
  for (const part of [0.34, 0.2, 0.1]) {
    const way = shadeRight ? 1 : -1, width = (shadeRight ? right - px : px - left) * part;
    g.poly([...flat, ...[...line].reverse().flatMap(([x, y], i) => under(x + way * width * (0.35 + 0.65 * (1 - i / 20)), y + 0.4))]).fill({ color: deep, alpha: 0.2 * alpha });
    g.poly([...flat, ...[...line].reverse().flatMap(([x, y], i) => under(x - way * width * 0.6 * (0.3 + 0.7 * (1 - i / 20)), y + 0.5))]).fill({ color: lit, alpha: 0.2 * alpha });
  }
  // Ripples on the bright slope, along the wind.
  const from = shadeRight ? left : endX, to = shadeRight ? endX : right;
  for (let i = 0; i < high * 1.1; i++) {
    const t = rng(), y = top + high * (0.28 + 0.7 * t), x = from + (to - from) * (0.12 + 0.76 * rng()), long = (5 + 13 * t) * (0.6 + rng() * 0.7);
    if (ridge(x - long / 2) > y - 1.5 || ridge(x + long / 2) > y - 1.5) continue;
    g.moveTo(x - long / 2, y).quadraticCurveTo(x, y - 1.1 + rng() * 0.8, x + long / 2, y + 0.4).stroke({ color: i % 3 ? shade : lit, width: 0.35 + t * 0.25, alpha: 0.34 * alpha, cap: "round" });
  }
  // The foot of a dune has no edge.
  for (let i = 0; i < 4; i++) g.ellipse((left + right) / 2, foot + 1, (right - left) * (0.5 - i * 0.04), 2.6 - i * 0.5).fill({ color: sand, alpha: 0.24 * alpha });
}

/** The dunes of a land, the far ones first. */
function dunesOf(land: number, many: "sea" | "few") {
  const { at, often } = choicesOf(land, 0x510e527f), side = often(0.5, false) ? -1 : 1, flip = (x: number) => side < 0 ? 2 * HERO_X - x : x;
  const make = (x: number, top: number, wideLeft: number, wideRight: number, lean: number): Dune => {
    const way = side < 0 ? { left: flip(x) - wideRight, right: flip(x) + wideLeft } : { left: x - wideLeft, right: x + wideRight };
    return { x: flip(x), top, ...way, lean: lean * side };
  };
  const far = [[-96, 128], [18, 124], [128, 130], [236, 122], [352, 127], [452, 129]].map(([x, top]) => make(x + at(0, -18, 18), top + at(0, -5, 4), at(86, 70, 108), at(74, 58, 96), at(10, -18, 30)));
  if (many === "few") return { far: far.filter((_, i) => i % 2 === (land ? 0 : 1)), near: [] as Dune[] };
  const near = [
    make(at(304, 286, 330), at(97, 90, 106), at(170, 140, 190), at(128, 104, 150), at(-42, -62, -12)),
    make(at(58, 26, 78), at(108, 101, 117), at(150, 120, 180), at(118, 96, 140), at(34, 8, 54)),
    make(at(-92, -120, -70), at(122, 114, 130), at(110, 90, 130), at(96, 80, 120), at(24, 8, 40)),
    make(at(438, 410, 460), at(119, 112, 128), at(120, 96, 140), at(120, 96, 140), at(-20, -40, 10)),
  ];
  return { far, near };
}

/** The line along which the flags of the SOUL goals stand. */
export function desertRidge(garden: Garden): Line {
  const { land } = garden.shape, view = viewOf(placeOf(garden)).id, { far, near } = dunesOf(land, view === "dunes" ? "sea" : "few");
  const lines = [...far.map((dune) => ridgeOf(dune, 153)), ...near.map((dune) => ridgeOf(dune, 164))];
  return view === "dunes" ? (x) => Math.min(PLAIN, ...lines.map((line) => line(x))) : (x) => garden.cachedMeadow.farY + garden.shape.ranges[2](x);
}

const beast = (g: Graphics, x: number, y: number, s: number, way: number, color: number, load: number, pace: number) => {
  const at = (dx: number, dy: number) => [x + way * dx * s, y - dy * s] as const;
  // A dromedary: legs, a body with one hump, and a neck like an S.
  for (const [foot, hip] of [[-2.6 + pace, -2.2], [-1.6 - pace, -1.9], [1.5 + pace, 1.6], [2.5 - pace, 2]] as const) g.moveTo(...at(foot, 0)).lineTo(...at(hip + 0.15, 2.1)).lineTo(...at(hip, 4)).stroke({ color, width: 0.62 * s, cap: "round", join: "round" });
  g.ellipse(...at(0, 4.5), 3.3 * s, 1.45 * s).fill(color).ellipse(...at(-0.4, 5.8), 1.7 * s, 1.35 * s).fill(load)
    .moveTo(...at(2.7, 4.6)).bezierCurveTo(...at(4.6, 3.4), ...at(4.5, 5.6), ...at(4.9, 7.4)).stroke({ color, width: 0.95 * s, cap: "round" })
    .ellipse(...at(5.5, 7.6), 1.15 * s, 0.55 * s).fill(color)
    .moveTo(...at(-3.2, 4.6)).lineTo(...at(-3.7, 2.8)).stroke({ color, width: 0.35 * s, cap: "round" });
};

/** Camels one behind the other, along a crest. */
function caravan(g: Graphics, yAt: Line, x: number, way: number, count: number, size: number, color: number, cloths: readonly number[]) {
  for (let i = 0; i < count; i++) {
    const cx = x - way * i * 11.5 * size, y = yAt(cx) + 0.6;
    if (i < count - 1) g.moveTo(cx - way * 3.4 * size, y - 4.6 * size).quadraticCurveTo(cx - way * 5 * size, y - 3.6 * size, cx - way * 6.2 * size, yAt(cx - way * 11.5 * size) - 6.6 * size).stroke({ color, width: 0.22 * size, alpha: 0.8 });
    beast(g, cx, y, size, way, color, cloths[i % cloths.length], i % 2 ? 0.35 : -0.3);
  }
  // The one who leads them.
  const wx = x + way * 9.5 * size, wy = yAt(wx) + 0.6;
  g.poly([wx - 0.9 * size, wy, wx - 0.55 * size, wy - 4.2 * size, wx + 0.55 * size, wy - 4.2 * size, wx + 0.95 * size, wy]).fill(cloths[0]).circle(wx, wy - 4.9 * size, 0.8 * size).fill(color);
}

/** A tent of goat hair: dark, low and wide, open to the front. */
function tent(g: Graphics, x: number, y: number, s: number, dark: number, lit: number, glow: number) {
  const top = y - 7 * s;
  softGlow(g, x, y - 2 * s, 13 * s, 0xffc56b, 0.1 + 0.34 * glow);
  g.poly([x - 13 * s, y, x - 9 * s, y - 3.4 * s, x - 4.5 * s, top, x, y - 5.6 * s, x + 4.5 * s, top, x + 9 * s, y - 3.4 * s, x + 13 * s, y]).fill(dark);
  for (const way of [-1, 1]) g.poly([x + way * 4.5 * s, top, x + way * 9 * s, y - 3.4 * s, x + way * 13 * s, y, x + way * 7 * s, y]).fill({ color: lit, alpha: way < 0 ? 0.3 : 0.14 });
  g.poly([x - 4.6 * s, y, x - 3.4 * s, y - 4 * s, x + 3.4 * s, y - 4 * s, x + 4.6 * s, y]).fill(lerpColor(0x3b2417, 0xffc878, 0.25 + 0.6 * glow));
  for (const way of [-1, 1]) g.moveTo(x + way * 4.5 * s, top).lineTo(x + way * 16 * s, y + 0.6).stroke({ color: lit, width: 0.3, alpha: 0.6 });
  for (let i = -3; i <= 3; i++) g.moveTo(x + i * 3.2 * s, y - (5.6 - Math.abs(i) * 1) * s).lineTo(x + i * 3.9 * s, y - 0.3).stroke({ color: lit, width: 0.35 * s, alpha: 0.22 });
}

type Earth = { wall: number; lit: number; shade: number; wood: number; window: number; glow: number };
/** A house of rammed earth with a flat roof. A `tower` gets narrower upwards and has steps at its corners. */
function earthHouse(g: Graphics, rng: () => number, x: number, y: number, w: number, h: number, sun: number, { wall, lit, shade, wood, window, glow }: Earth, tower: boolean) {
  const narrow = tower ? w * 0.1 : w * 0.02, l = x - w / 2, r = x + w / 2, top = y - h, cut = x - sun * w * 0.16;
  g.poly([l, y, l + narrow, top, r - narrow, top, r, y]).fill(wall);
  // The corner between the side in the sun and the side in the shade.
  g.poly(sun < 0 ? [cut, y, cut, top, r - narrow, top, r, y] : [l, y, l + narrow, top, cut, top, cut, y]).fill({ color: shade, alpha: 0.5 });
  g.poly(sun < 0 ? [l, y, l + narrow, top, cut, top, cut, y] : [cut, y, cut, top, r - narrow, top, r, y]).fill({ color: lit, alpha: 0.26 });
  g.rect(l + narrow - 0.3, top - 0.5, w - narrow * 2 + 0.6, 0.9).fill(lit);
  if (tower) {
    for (const cx of [l + narrow, r - narrow - w * 0.2]) g.rect(cx, top - 2.3, w * 0.2, 2.2).fill(wall).rect(cx + w * 0.05, top - 3.5, w * 0.1, 1.4).fill(wall);
    // Patterns of sunk bricks under the roof.
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) g.poly([l + narrow + w * (0.14 + i * 0.2), top + 2.1 + row * 2.2, l + narrow + w * (0.2 + i * 0.2), top + 1.2 + row * 2.2, l + narrow + w * (0.26 + i * 0.2), top + 2.1 + row * 2.2, l + narrow + w * (0.2 + i * 0.2), top + 3 + row * 2.2]).fill({ color: shade, alpha: 0.75 });
  } else for (let i = 0; i < w / 3.4; i++) g.rect(l + 1.4 + i * 3.4, top + 1.2, 0.7, 0.7).fill({ color: wood, alpha: 0.8 });
  const rows = Math.max(1, Math.floor((h - (tower ? 7 : 3)) / 5)), cols = Math.max(1, Math.round(w / 6));
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    if (rng() < 0.3) continue;
    const wx = l + w * ((col + 0.5) / cols), wy = top + (tower ? 7 : 3.6) + row * 5, on = rng() < 0.5;
    g.rect(wx - 0.6, wy, 1.2, 1.9).fill(on ? lerpColor(window, 0xffd27a, glow) : window);
    if (on && glow > 0.3) softGlow(g, wx, wy + 1, 4, 0xffc56b, 0.3 * glow);
  }
  // Rain has washed the foot of the wall.
  g.rect(l, y - 1.3, w, 1.4).fill({ color: shade, alpha: 0.3 });
}

/** A table mountain: steep, cracked walls in layers, over a skirt of rubble that the rain has cut. */
function mesa(g: Graphics, rng: () => number, x: number, w: number, top: number, foot: number, { lit, sand, shade, deep }: SandColors, sun: number) {
  const h = w / 2, high = foot - top, neck = top + high * 0.46, steps = 34;
  // The wall bends in and out, and where it bends the light changes.
  const bends = Array.from({ length: steps + 1 }, (_, i) => Math.sin(i * 0.9 + x) * 0.5 + Math.sin(i * 2.3 + x * 0.3) * 0.35 + (rng() - 0.5) * 0.5);
  const at = (i: number, y: number) => { const k = (i / steps) * 2 - 1, t = (y - top) / high; return x + k * h * (0.66 + 0.06 * t) + bends[i] * 0.7; };
  const cap = bends.map((bend, i) => top + bend * 0.7 + 3.2 * Math.abs((i / steps) * 2 - 1) ** 7), low = bends.map((bend) => neck + bend * 2);
  g.poly([x - h * 1.12, foot, ...bends.flatMap((_, i) => [at(i, neck), low[i] - 1]), x + h * 1.12, foot]).fill(sand);
  for (let i = 0; i < steps; i++) {
    const face = (bends[i + 1] - bends[i]) * sun * -1 + (sun < 0 ? 0.5 - i / steps : i / steps - 0.5) * 1.1, color = face > 0 ? lerpColor(sand, lit, clamp(face * 0.5, 0, 0.5)) : lerpColor(sand, shade, clamp(-face * 0.6, 0, 0.7));
    g.poly([at(i, top), cap[i], at(i + 1, top) + 0.3, cap[i + 1], at(i + 1, neck) + 0.3, low[i + 1], at(i, neck), low[i]]).fill(color);
    // The rubble runs down in cones between small gullies.
    const fx = (k: number) => x + ((k / steps) * 2 - 1) * h * 1.12;
    g.poly([at(i, neck), low[i] - 0.6, at(i + 1, neck) + 0.3, low[i + 1] - 0.6, fx(i + 1) + 0.3, foot, fx(i), foot]).fill(lerpColor(color, sand, 0.62));
  }
  for (const [t, color, alpha] of [[0.1, deep, 0.3], [0.19, lit, 0.3], [0.25, deep, 0.22], [0.36, lit, 0.2]] as const) for (let i = 0; i < steps; i++)
    g.moveTo(at(i, top + high * t), cap[i] + high * t).lineTo(at(i + 1, top + high * t), cap[i + 1] + high * t).stroke({ color, width: 0.6, alpha });
  for (let i = 0; i < steps; i++) g.moveTo(at(i, top), cap[i]).lineTo(at(i + 1, top), cap[i + 1]).stroke({ color: lit, width: 0.6, alpha: 0.85 });
}

/** A dry shrub that grows out of a little heap of sand. */
function shrub(g: Graphics, rng: () => number, x: number, y: number, r: number, dark: number, light: number, sand: number) {
  for (let i = 0; i < 17; i++) {
    const turn = -Math.PI * (0.12 + 0.76 * (i / 16)) + (rng() - 0.5) * 0.2, long = r * (0.7 + rng() * 0.5), x1 = x + Math.cos(turn) * long, y1 = y + Math.sin(turn) * long * 0.72;
    g.moveTo(x, y).quadraticCurveTo(x + Math.cos(turn) * long * 0.4, y + Math.sin(turn) * long * 0.55, x1, y1).stroke({ color: i % 3 ? dark : light, width: 0.35 + r * 0.04, cap: "round", alpha: 0.95 });
    g.circle(x1, y1, 0.3 + r * 0.05).fill({ color: light, alpha: 0.9 });
  }
  g.ellipse(x, y + r * 0.05, r * 1.15, r * 0.2).fill(sand);
}

export function drawDesert(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG, shape, currentHorizonColor: haze, palette: p } = garden, { tint, bandColors } = light, { land, mirror: m } = shape;
  const rng = randomOf(garden, 0x6a09e667), sun = sunSide(celestial), view = viewOf(placeOf(garden)).id, { at, often, pick } = choicesOf(land, 0x1f83d9ab ^ 0x77), night = 1 - celestial.daylight;
  const dyed = (day: number, dark: number, strength = 0.92) => lerpColor(tint(day, strength), dark, night * 0.4);
  const sands: SandColors = { lit: dyed(0xffd79a, 0x5a5f8c), sand: dyed(0xe3a767, 0x363f6a), shade: dyed(0xa6633f, 0x1d2750), deep: dyed(0x7e4532, 0x151d40) };
  const mist = (part: number): SandColors => ({ lit: lerpColor(sands.lit, haze, part), sand: lerpColor(sands.sand, haze, part), shade: lerpColor(sands.shade, haze, part), deep: lerpColor(sands.deep, haze, part) });
  const cloths = [tint(0x3f6da0, 0.8), tint(0xb7402f, 0.8), tint(0xe9dcc0, 0.7), tint(0xd08c2e, 0.8)], leaves = { bark: dyed(0x7a5c40, 0x1c2242), barkLit: dyed(0xa9855c, 0x3a4066), leaf: dyed(0x47703f, 0x14223c), leafLit: dyed(0x95ab58, 0x33456a) };
  const earth: Earth = { wall: dyed(0xc98a5c, 0x343a62), lit: dyed(0xf3c48e, 0x5d628c), shade: dyed(0x874b32, 0x1a2147), wood: dyed(0x4f3122, 0x12162e), window: dyed(0x3f2618, 0x0e1228), glow: clamp(night * 1.2, 0, 1) };
  const scrub = [dyed(0x6f7344, 0x1b2640), dyed(0xa9a465, 0x39456a)] as const;

  const { far, near } = dunesOf(land, view === "dunes" ? "sea" : "few");
  for (const dune of far) drawDune(farHillsG, rng, dune, 153, mist(0.42), sun);
  if (view === "stones") for (const [x, w, top] of [[at(64, 24, 96), at(118, 84, 140), at(108, 102, 116)], [at(292, 262, 330), at(92, 70, 130), at(114, 106, 122)], [at(408, 380, 430), at(110, 80, 140), at(110, 104, 120)]] as const)
    mesa(farHillsG, rng, m(x), w, top, 154, { ...mist(0.24), sand: lerpColor(dyed(0xa9684a, 0x2a3058), haze, 0.24) }, sun);
  hazeUnder(farHillsG, () => 132, haze, 0.045, 0, 4, PLAIN + 2);
  // The plain in front of them.
  const plainColor = view === "stones" ? lerpColor(sands.sand, dyed(0x6d5a50, 0x20264a), 0.58) : view === "village" ? lerpColor(sands.sand, dyed(0xa9764e, 0x2a3158), 0.5) : sands.sand;
  const rim: Line = (x) => PLAIN - 7 + 1.6 * Math.sin(x * 0.021 + at(0.4, 0, 6)) + 0.7 * Math.sin(x * 0.067 + 1);
  for (const dune of near) drawDune(farHillsG, rng, dune, 164, mist(dune.top > 115 ? 0.26 : 0.1), sun);
  if (view === "dunes") for (let i = 0; i < 5; i++) range(midHillsG, rim, lerpColor(plainColor, haze, 0.16), 0.26, 3 + i * 2, 240);
  else range(midHillsG, rim, lerpColor(plainColor, haze, 0.2), 1, 0, 240);
  for (let i = 0; i < 4; i++) range(midHillsG, rim, plainColor, 0.3, 8 + i * 4, 240);

  if (view === "dunes" && often(0.6, true)) {
    const lead = near[1], ridge = ridgeOf(lead, 164), way = lead.lean > 0 ? 1 : -1;
    caravan(farHillsG, ridge, lead.x - way * at(24, 18, 44) + (way > 0 ? 0 : 0), way, 3 + pick(3), 0.92, sands.deep, cloths);
  }
  if (view === "oasis") {
    const sky = sampleSky(bandColors, 0.6), pool = lerpColor(dyed(0x4f9a94, 0x1b2c58), sky, 0.42), bank = dyed(0x6d8a48, 0x1d2c48), cx = HERO_X + at(0, -14, 14);
    // A grove behind the water, its picture in the water, and green on the bank.
    const stand = Array.from({ length: 17 }, (_, i) => ({ x: cx + (i % 2 ? 1 : -1) * (26 + (i >> 1) * at(17, 14, 19) + rng() * 9), y: 160 + rng() * 4, tall: 23 + rng() * 19, way: rng() < 0.5 ? -1 : 1 })).sort((a, b) => a.y - b.y);
    for (const { x, y, tall, way } of stand) { midHillsG.ellipse(x, y + 0.4, 8, 1.4).fill({ color: bank, alpha: 0.9 }); palm(midHillsG, rng, x, y, tall, way * 0.45, leaves); }
    for (const [grow, color, alpha] of [[9, bank, 0.5], [5, bank, 0.8], [1.6, lerpColor(sands.shade, bank, 0.4), 1]] as const) midHillsG.ellipse(cx, POOL.y, POOL.wide + grow, POOL.high + grow * 0.34).fill({ color, alpha });
    midHillsG.ellipse(cx, POOL.y, POOL.wide, POOL.high).fill(pool).ellipse(cx, POOL.y - 1.2, POOL.wide * 0.94, POOL.high * 0.66).fill({ color: lerpColor(sky, 0xffffff, 0.25 * celestial.daylight), alpha: 0.5 });
    for (const { x, tall } of stand) {
      const across = Math.abs(x - cx) / POOL.wide;
      const deep = POOL.high * Math.sqrt(Math.max(0, 1 - across * across));
      if (across < 0.94) for (let y = POOL.y - deep * 0.9; y < POOL.y + deep * 0.75; y += 0.8) {
        const far = (y - POOL.y + deep) / (deep * 2), wide = far < 0.45 ? 0.9 : 3 + tall * 0.16;
        midHillsG.ellipse(x + Math.sin(y * 3.1 + x) * 0.9, y, wide * (0.7 + rng() * 0.5), 0.34).fill({ color: far < 0.45 ? leaves.bark : leaves.leaf, alpha: 0.42 - far * 0.2 });
      }
    }
    for (let i = 0; i < 26; i++) { const u = rng() * 2 - 1, v = rng() * 2 - 1; if (u * u + v * v < 0.86) midHillsG.ellipse(cx + u * POOL.wide, POOL.y + v * POOL.high, 3 + rng() * 9, 0.25 + rng() * 0.25).fill({ color: lerpColor(sky, 0xffffff, 0.5 * celestial.daylight), alpha: 0.4 }); }
    glitter(midHillsG, rng, clamp(celestial.x, cx - 70, cx + 70), POOL.y - 4, POOL.y + 4, celestial.kind === "sun" ? p.sunCore : p.sunHalo, 0.5);
    for (let i = 0; i < 12; i++) { const turn = (i / 12) * 6.28 + rng() * 0.3, x = cx + Math.cos(turn) * (POOL.wide + 1); reeds(midHillsG, rng, x, POOL.y + Math.sin(turn) * (POOL.high + 1) + 1, 6 + rng() * 5, leaves.leaf, leaves.leafLit, leaves.bark); }
    if (often(0.6, true)) tent(midHillsG, m(at(318, 306, 334)), 169, 0.92, dyed(0x4b3428, 0x12162c), sands.lit, night);
  }
  if (view === "village") {
    // Houses on a low hill, the towers among them, and a grove at its foot.
    const cx = m(at(86, 66, 102)), hill: Line = (x) => 160 - 15 * Math.max(0, 1 - ((x - cx) / 104) ** 2) ** 1.2;
    range(midHillsG, hill, lerpColor(plainColor, sands.shade, 0.18), 1, 0, 200);
    sunnyEdge(midHillsG, hill, sands.lit, 0.5);
    const houses = Array.from({ length: 15 }, (_, i) => ({ x: cx + ((i * 0.618) % 1 * 2 - 1) * 74, row: i % 3, tower: i % 4 === 1 })).sort((a, b) => a.row - b.row);
    for (const { x, row, tower } of houses) {
      const w = tower ? 10.5 + rng() * 2.5 : 13 + rng() * 10, part = [0.3, 0.14, 0][row], tone = rng() * 0.16, wall = lerpColor(lerpColor(earth.wall, earth.lit, tone), haze, part);
      earthHouse(midHillsG, rng, x, hill(x) + 2.5 + row * 4, w, (tower ? 25 : 10) + rng() * 6, sun, { ...earth, wall, lit: lerpColor(earth.lit, haze, part), shade: lerpColor(earth.shade, haze, part) }, tower);
    }
    for (let i = 0; i < 11; i++) { const x = cx - 92 + i * 18 + rng() * 8; palm(midHillsG, rng, x, 170 + rng() * 3, 15 + rng() * 11, rng() < 0.5 ? -0.5 : 0.5, leaves); }
    const other = m(at(304, 286, 322));
    for (let i = 0; i < 7; i++) palm(midHillsG, rng, other + (i - 3) * 15 + rng() * 7, 165 + rng() * 5, 17 + rng() * 13, rng() < 0.5 ? -0.5 : 0.5, leaves);
    for (let i = 0; i < 150; i++) {
      const at = i % 3 ? cx - 100 + rng() * 200 : other - 56 + rng() * 112, y = 170.5 + rng() * 3.4, r = 1.3 + rng() * 2;
      midHillsG.ellipse(at, y, r * 1.5, r * 0.8).fill({ color: lerpColor(leaves.leaf, leaves.leafLit, rng() * 0.5), alpha: 0.9 }).ellipse(at + sun * r * 0.4, y - r * 0.35, r * 0.8, r * 0.34).fill({ color: leaves.leafLit, alpha: 0.5 });
    }
  }

  const ground: Line = shape.meadow;
  if (view === "stones") {
    const dark = { stone: dyed(0x574a44, 0x1a1f3c), lit: dyed(0xa89486, 0x4a5078), dark: dyed(0x2c2422, 0x0c1024), moss: 0 };
    for (let i = 0; i < 260; i++) { const t = rng() ** 0.7, y = PLAIN - 4 + t * 24, r = 0.3 + t * 1.1 * rng(); midHillsG.ellipse(-180 + rng() * (W + 360), y, r * 1.5, r).fill({ color: i % 4 ? dark.stone : dark.lit, alpha: 0.75 }); }
    for (let i = 0; i < 11; i++) boulder(midHillsG, m(-60 + i * 46 + rng() * 26), 166 + rng() * 9, 1.8 + rng() * 2.8, dark, sun, false);
    if (often(0.5, true)) { const way = shape.side < 0 ? -1 : 1, x = m(at(252, 236, 300)); caravan(midHillsG, () => 161, x, -way, 3 + pick(2), 0.96, dark.dark, cloths); }
  }
  for (let i = 0; i < (view === "dunes" ? 5 : 9); i++) shrub(midHillsG, rng, m(-50 + i * (view === "dunes" ? 96 : 54) + rng() * 30), 171 + rng() * 5, 2.6 + rng() * 2.6, ...scrub, plainColor);

  const color = view === "stones" ? lerpColor(plainColor, sands.sand, 0.22) : view === "village" ? lerpColor(plainColor, sands.lit, 0.12) : lerpColor(sands.sand, sands.lit, 0.3);
  for (let i = 0; i < 5; i++) range(meadowG, ground, color, 0.36, i * 1.5, 250);
  range(meadowG, ground, color, 1, 8, 250);
  return color;
}

/** What lies on the sand in front: ripples are drawn by the beach, this adds the shrubs, the stones and a track. */
export function drawDesertFloor(garden: Garden, light: SkyLight, celestial: CelestialState, ground: number) {
  const g = garden.meadowG, { land } = garden.shape, rng = randomOf(garden, 0x3ad8025f), view = viewOf(placeOf(garden)).id, sun = sunSide(celestial), { tint } = light, night = 1 - celestial.daylight;
  const dyed = (day: number, dark: number) => lerpColor(tint(day, 0.92), dark, night * 0.4);
  const stones = view === "stones" ? { stone: dyed(0x564a45, 0x1a1f3c), lit: dyed(0xb39d8d, 0x4a5078), dark: dyed(0x2a2220, 0x0c1024), moss: 0 } : { ...stoneColors(garden, light), stone: dyed(0xb07f5c, 0x343a5e), lit: dyed(0xf2c99a, 0x656b92), dark: dyed(0x6b412c, 0x141a36) };
  const free = (x: number, y: number) => Math.abs(x - HERO_X) > 44 || y > 216;
  if (view === "stones") for (let i = 0; i < 520; i++) {
    const y = 180 + rng() ** 0.85 * 220, x = -120 + rng() * (W + 240), r = (0.35 + rng() * 0.9) * (0.5 + (y - 180) / 90);
    if (!free(x, y)) continue;
    g.ellipse(x, y + r * 0.3, r * 1.5, r * 0.7).fill({ color: stones.dark, alpha: 0.35 }).ellipse(x, y, r * 1.25, r * 0.8).fill({ color: i % 5 ? stones.stone : lerpColor(stones.stone, stones.lit, 0.4), alpha: 0.95 }).ellipse(x + sun * r * 0.3, y - r * 0.28, r * 0.6, r * 0.26).fill({ color: stones.lit, alpha: 0.5 });
  }
  const many = view === "stones" ? 13 : view === "village" ? 7 : 3;
  for (let i = 0; i < many; i++) {
    const y = 196 + rng() * 150, x = HERO_X + (i % 2 ? 1 : -1) * (64 + rng() * 140), r = (1.6 + rng() * 3.4) * (0.7 + (y - 180) / 120);
    boulder(g, x, y, r, stones, sun, false);
    if (rng() < 0.6) boulder(g, x + r * 1.5, y + r * 0.24, r * 0.5, stones, sun, false);
  }
  for (let i = 0; i < (view === "dunes" ? 4 : 7); i++) {
    const y = 192 + rng() * 130, x = HERO_X + (i % 2 ? -1 : 1) * (74 + rng() * 130);
    shrub(g, rng, x, y, (3.4 + rng() * 3.4) * (0.7 + (y - 180) / 110), dyed(0x6c7040, 0x1b2640), dyed(0xb0a866, 0x414c70), ground);
  }
  if (view === "stones") return;
  // A small animal has run over the sand in the night.
  const from = HERO_X + 190 * garden.shape.side, print = lerpColor(ground, dyed(0x8a5433, 0x1a2146), 0.55);
  for (let i = 0; i < 44; i++) {
    const t = i / 43, x = from - garden.shape.side * t * 330, y = 232 + t * 66 + Math.sin(t * 7 + land % 5) * 9, s = 0.55 + (y - 200) / 130;
    g.ellipse(x, y + (i % 2 ? 1.5 : -1.5) * s, 1.05 * s, 0.6 * s).fill({ color: print, alpha: 0.55 });
  }
}
